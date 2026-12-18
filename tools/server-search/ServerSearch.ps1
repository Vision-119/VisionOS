# =============================================================
#  서버 자료 검색기 (비전정보통신 영업본부용)
#  - 사업명/회사명으로 회사 서버(Z: RaiDrive) 폴더·파일 검색
#  - 결과를 클릭하면 아래 창에 폴더 내용 미리보기
#  실행: 같은 폴더의 ServerSearch_Run.bat 더블클릭
# =============================================================

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
[System.Windows.Forms.Application]::EnableVisualStyles()

$DefaultRoot = 'Z:\02.영업본부'
$MaxResults  = 2000
$AppDir      = Join-Path $env:LOCALAPPDATA 'ServerSearch'
$IndexPath   = Join-Path $AppDir 'index.tsv'
$SettingPath = Join-Path $AppDir 'settings.txt'
if (-not (Test-Path $AppDir)) { New-Item -ItemType Directory -Path $AppDir | Out-Null }

# ---------- 웹 링크(vsfind://) 받기 · 한 창만 띄우기 ----------
#  개인비서(직원용) 웹의 「서버 자료 검색기에서 전체 검색」 → vsfind://search?q=검색어&path=범위
#  VISION OS 홈 「서버 검색」 → vsfind://search?q=검색어&dept=05.생산팀 (dept: 처음 실행 때 검색 위치로 쓰는 부서 폴더)
#  링크 연결은 같은 폴더의 vsfind_register.bat 를 한 번 실행하면 됩니다. (해제: vsfind_unregister.bat)
$RequestPath = Join-Path $AppDir 'request.txt'
function Parse-VsLink([string]$link) {
    if (-not $link -or $link -notmatch '^vsfind:') { return $null }
    $r = @{ q = ''; path = ''; dept = '' }
    $i = $link.IndexOf('?'); if ($i -lt 0) { return $r }
    foreach ($kv in $link.Substring($i + 1).Split('&')) {
        $p = $kv.Split([char[]]'=', 2); if ($p.Count -lt 2) { continue }
        try { $v = [Uri]::UnescapeDataString($p[1].Replace('+', ' ')).Trim() } catch { continue }
        $v = $v -replace '[\r\n\t]', ' '
        switch ($p[0].ToLower()) { 'q' { $r.q = $v } 'path' { $r.path = $v } 'dept' { $r.dept = $v } }
    }
    if ($r.q.Length -gt 200) { $r.q = $r.q.Substring(0, 200) }
    if ($r.path.Length -gt 400) { $r.path = '' }
    # 부서 폴더는 드라이브 맨 위 'NN.이름' 한 단계만 허용 (예: 05.생산팀). 그 밖의 값은 버림.
    if ($r.dept -notmatch '^\d{2}\.[^\\/:*?"<>|.]{1,40}$') { $r.dept = '' }
    return $r
}
$LinkReq = $null
if ($args.Count -gt 0) { $LinkReq = Parse-VsLink ([string]$args[0]) }
$mutexNew = $false
$AppMutex = New-Object System.Threading.Mutex($true, 'Local\VisionServerSearch', [ref]$mutexNew)
if (-not $mutexNew) {
    # 이미 열려 있으면 그 창에 검색을 넘기고 끝냄 (요청이 없으면 창만 앞으로)
    $body = if ($LinkReq) { "{0}`n{1}" -f $LinkReq.q, $LinkReq.path } else { '' }
    try { Set-Content -LiteralPath $RequestPath -Value $body -Encoding UTF8 } catch {}
    exit
}
Remove-Item -LiteralPath $RequestPath -Force -ErrorAction SilentlyContinue

# ---------- 빠른 목록 작성/검색 엔진 (C#) ----------
$engine = @'
using System;
using System.Collections.Generic;
using System.IO;
using System.Text;
using System.Threading;
using System.IO.Compression;
using System.Xml;

public class SsEntry {
    public bool IsDir;
    public string Path;
    public string Name;
    public long Size;
    public DateTime Modified;
    public string Year = "";      // 연도 (예: 2026)
    public string Category = "";  // 구분 (예: 공사)
    public string Org = "";       // 발주처·부서 (예: 평택시청 › 생태하천과)
    public string Project = "";   // 사업명
}

// 결과 목록 열 클릭 정렬
public class SsSorter : System.Collections.IComparer {
    public int Column; public bool Asc = true; public int SizeColumn = -1;
    public int Compare(object x, object y) {
        System.Windows.Forms.ListViewItem a = (System.Windows.Forms.ListViewItem)x;
        System.Windows.Forms.ListViewItem b = (System.Windows.Forms.ListViewItem)y;
        int r;
        if (Column == SizeColumn) {
            r = ((SsEntry)a.Tag).Size.CompareTo(((SsEntry)b.Tag).Size);
        } else {
            string ta = Column < a.SubItems.Count ? a.SubItems[Column].Text : "";
            string tb = Column < b.SubItems.Count ? b.SubItems[Column].Text : "";
            r = string.Compare(ta, tb, StringComparison.CurrentCultureIgnoreCase);
        }
        return Asc ? r : -r;
    }
}

public static class SsIndex {
    public static List<SsEntry> Entries = new List<SsEntry>();
    public static volatile int ScanCount = 0;
    public static volatile int ErrorCount = 0;
    public static volatile bool Building = false;
    public static volatile bool Cancel = false;
    public static string CurrentDir = "";
    public static string LastError = "";
    public static string Root = "";
    public static DateTime BuiltAt = DateTime.MinValue;
    static readonly object Lk = new object();

    // ----- 경로에서 연도/구분/발주처/사업명 추출 -----
    static string FindYear(string seg) {
        int k = seg.IndexOf('년');
        while (k > 0) {
            int j = k;
            while (j > 0 && char.IsDigit(seg[j - 1])) j--;
            int len = k - j;
            if (len == 4 && seg[j] == '2') return seg.Substring(j, 4);
            if (len == 2) return "20" + seg.Substring(j, 2);
            k = seg.IndexOf('년', k + 1);
        }
        if (seg.Length >= 4 && seg.StartsWith("20") && char.IsDigit(seg[2]) && char.IsDigit(seg[3])
            && (seg.Length == 4 || !char.IsDigit(seg[4]))) return seg.Substring(0, 4);
        return null;
    }
    static bool IsLetterCat(string seg) {   // 예: "B. 공사"
        return seg.Length >= 2 && seg[0] < 128 && char.IsLetter(seg[0]) && (seg[1] == '.' || seg[1] == ')' || seg[1] == '_');
    }
    static bool IsNumbered(string seg) {    // 예: "06. 하천변 ..." / "06_..." / "06) ..."
        int i = 0;
        while (i < seg.Length && char.IsDigit(seg[i])) i++;
        if (i == 0 || i > 3 || i >= seg.Length) return false;
        char c = seg[i];
        return c == '.' || c == '_' || c == ')' || c == '-';
    }
    static string StripPrefix(string seg) {
        int i = 0;
        while (i < seg.Length && char.IsLetterOrDigit(seg[i]) && i < 3) i++;
        if (i < seg.Length && (seg[i] == '.' || seg[i] == '_' || seg[i] == ')' || seg[i] == '-')) i++;
        else return seg;
        return seg.Substring(i).Trim();
    }
    public static void Analyze(SsEntry e, string root) {
        string rel = e.Path;
        if (root.Length > 0 && rel.StartsWith(root, StringComparison.OrdinalIgnoreCase)) rel = rel.Substring(root.Length);
        string[] segs = rel.Split(new char[] { '\\', '/' }, StringSplitOptions.RemoveEmptyEntries);
        int n = segs.Length;
        int lastDir = e.IsDir ? n : n - 1;   // 파일 이름 자체는 분류 대상에서 제외
        int yearIdx = -1;
        for (int i = 0; i < Math.Min(lastDir, 3); i++) {
            string y = FindYear(segs[i]);
            if (y != null) { e.Year = y; yearIdx = i; break; }
        }
        int i0 = yearIdx + 1;
        if (i0 < lastDir && IsLetterCat(segs[i0])) { e.Category = StripPrefix(segs[i0]); i0++; }
        int proj = -1;
        for (int i = i0; i < lastDir; i++) {
            if (IsNumbered(segs[i])) { proj = i; break; }
        }
        int orgEnd = proj >= 0 ? proj : lastDir;
        if (orgEnd > i0) e.Org = string.Join(" › ", segs, i0, orgEnd - i0);
        if (proj >= 0) e.Project = StripPrefix(segs[proj]);
    }
    public static string[] GetYears() {
        List<SsEntry> src; lock (Lk) { src = Entries; }
        SortedSet<string> set = new SortedSet<string>();
        foreach (SsEntry e in src) if (e.Year.Length > 0) set.Add(e.Year);
        List<string> l = new List<string>(set); l.Reverse();
        return l.ToArray();
    }

    static bool Skip(string name) {
        if (name.StartsWith("~$")) return true;
        string n = name.ToLowerInvariant();
        return n == "thumbs.db" || n == "desktop.ini" || n == ".ds_store";
    }

    public static void StartBuild(string root, string savePath) {
        if (Building) return;
        Building = true; Cancel = false; ScanCount = 0; ErrorCount = 0; LastError = "";
        Thread t = new Thread(delegate() { Worker(root, savePath); });
        t.IsBackground = true;
        t.Start();
    }

    static void Worker(string root, string savePath) {
        List<SsEntry> list = new List<SsEntry>();
        try {
            Stack<DirectoryInfo> stack = new Stack<DirectoryInfo>();
            stack.Push(new DirectoryInfo(root));
            while (stack.Count > 0 && !Cancel) {
                DirectoryInfo d = stack.Pop();
                CurrentDir = d.FullName;
                FileSystemInfo[] items;
                try { items = d.GetFileSystemInfos(); }
                catch (Exception) { ErrorCount++; continue; }
                foreach (FileSystemInfo it in items) {
                    if (Skip(it.Name)) continue;
                    SsEntry e = new SsEntry();
                    e.Path = it.FullName;
                    e.Name = it.Name;
                    try { e.Modified = it.LastWriteTime; } catch (Exception) { }
                    DirectoryInfo di = it as DirectoryInfo;
                    if (di != null) {
                        e.IsDir = true;
                        if ((it.Attributes & FileAttributes.ReparsePoint) == 0) stack.Push(di);
                    } else {
                        try { e.Size = ((FileInfo)it).Length; } catch (Exception) { }
                    }
                    list.Add(e);
                    ScanCount++;
                }
            }
            if (!Cancel) {
                foreach (SsEntry x in list) Analyze(x, root);
                lock (Lk) { Entries = list; Root = root; BuiltAt = DateTime.Now; }
                Save(savePath);
            }
        } catch (Exception ex) {
            LastError = ex.Message;
        } finally {
            Building = false;
        }
    }

    public static void Save(string path) {
        using (StreamWriter w = new StreamWriter(path, false, new UTF8Encoding(false))) {
            w.WriteLine("#ROOT\t" + Root + "\t" + BuiltAt.Ticks);
            foreach (SsEntry e in Entries) {
                w.Write(e.IsDir ? "D\t" : "F\t");
                w.Write(e.Path); w.Write('\t');
                w.Write(e.Size); w.Write('\t');
                w.WriteLine(e.Modified.Ticks);
            }
        }
    }

    public static bool Load(string path) {
        if (!File.Exists(path)) return false;
        List<SsEntry> list = new List<SsEntry>();
        string root = ""; DateTime built = DateTime.MinValue;
        using (StreamReader r = new StreamReader(path, Encoding.UTF8)) {
            string line;
            while ((line = r.ReadLine()) != null) {
                string[] p = line.Split('\t');
                if (p.Length < 2) continue;
                if (p[0] == "#ROOT") {
                    root = p[1];
                    long t; if (p.Length > 2 && long.TryParse(p[2], out t)) built = new DateTime(t);
                    continue;
                }
                if (p.Length < 4) continue;
                SsEntry e = new SsEntry();
                e.IsDir = p[0] == "D";
                e.Path = p[1];
                e.Name = System.IO.Path.GetFileName(p[1].TrimEnd('\\'));
                long s; if (long.TryParse(p[2], out s)) e.Size = s;
                long m; if (long.TryParse(p[3], out m)) e.Modified = new DateTime(m);
                list.Add(e);
            }
        }
        foreach (SsEntry x in list) Analyze(x, root);
        lock (Lk) { Entries = list; Root = root; BuiltAt = built; }
        return true;
    }

    public static string[] ChildFolders(string parent) {
        List<SsEntry> src;
        lock (Lk) { src = Entries; }
        string prefix = parent.TrimEnd('\\') + "\\";
        SortedSet<string> names = new SortedSet<string>(StringComparer.CurrentCultureIgnoreCase);
        foreach (SsEntry e in src) {
            if (!e.IsDir || !e.Path.StartsWith(prefix, StringComparison.OrdinalIgnoreCase)) continue;
            if (e.Path.IndexOf('\\', prefix.Length) < 0) names.Add(e.Name);
        }
        return new List<string>(names).ToArray();
    }

    // mode: 0=전체, 1=폴더만, 2=파일만
    public static List<SsEntry> Search(string query, int mode, bool inPath, string year, string scope, int max, out int total) {
        total = 0;
        List<SsEntry> hits = new List<SsEntry>();
        string[] keys = query.Split(new char[] { ' ', '\t', ',' }, StringSplitOptions.RemoveEmptyEntries);
        if (keys.Length == 0 && scope.Length == 0) return hits;
        string prefix = scope.Length == 0 ? "" : scope.TrimEnd('\\') + "\\";
        List<SsEntry> src; string root;
        lock (Lk) { src = Entries; root = Root; }
        foreach (SsEntry e in src) {
            if (prefix.Length > 0 && !e.Path.StartsWith(prefix, StringComparison.OrdinalIgnoreCase)) continue;
            if (mode == 1 && !e.IsDir) continue;
            if (mode == 2 && e.IsDir) continue;
            if (year.Length > 0 && e.Year != year) continue;
            string target = e.Name;
            if (inPath) {
                target = e.Path;
                if (root.Length > 0 && target.StartsWith(root, StringComparison.OrdinalIgnoreCase))
                    target = target.Substring(root.Length);
            }
            bool ok = true;
            foreach (string k in keys) {
                if (target.IndexOf(k, StringComparison.OrdinalIgnoreCase) < 0) { ok = false; break; }
            }
            if (ok) hits.Add(e);
        }
        total = hits.Count;
        hits.Sort(delegate(SsEntry a, SsEntry b) {
            if (a.IsDir != b.IsDir) return a.IsDir ? -1 : 1;
            return string.Compare(a.Path, b.Path, StringComparison.OrdinalIgnoreCase);
        });
        if (hits.Count > max) hits.RemoveRange(max, hits.Count - max);
        return hits;
    }
}

public static class SsWorkbook {
    const string SheetNs = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
    const string DocRel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
    const string PackageRel = "http://schemas.openxmlformats.org/package/2006/relationships";

    static void Part(ZipArchive zip, string name, string xml) {
        using (StreamWriter writer = new StreamWriter(zip.CreateEntry(name).Open(), new UTF8Encoding(false))) {
            writer.Write(xml);
        }
    }

    static void Row(XmlWriter writer, params string[] cells) {
        writer.WriteStartElement("row", SheetNs);
        foreach (string value in cells) {
            writer.WriteStartElement("c", SheetNs);
            writer.WriteAttributeString("t", "inlineStr");
            writer.WriteStartElement("is", SheetNs);
            writer.WriteStartElement("t", SheetNs);
            writer.WriteAttributeString("xml", "space", "http://www.w3.org/XML/1998/namespace", "preserve");
            writer.WriteString(value);
            writer.WriteEndElement();
            writer.WriteEndElement();
            writer.WriteEndElement();
        }
        writer.WriteEndElement();
    }

    public static void Write(string path, SsEntry[] entries) {
        if (entries.Length > 1048575) throw new ArgumentException("엑셀 행 한도를 초과했습니다. 검색 범위를 좁혀 주세요.");
        string temporary = path + "." + Guid.NewGuid().ToString("N") + ".tmp";
        try {
            using (FileStream file = new FileStream(temporary, FileMode.CreateNew))
            using (ZipArchive zip = new ZipArchive(file, ZipArchiveMode.Create)) {
                Part(zip, "[Content_Types].xml",
                    "<Types xmlns=\"http://schemas.openxmlformats.org/package/2006/content-types\">" +
                    "<Default Extension=\"rels\" ContentType=\"application/vnd.openxmlformats-package.relationships+xml\"/>" +
                    "<Default Extension=\"xml\" ContentType=\"application/xml\"/>" +
                    "<Override PartName=\"/xl/workbook.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml\"/>" +
                    "<Override PartName=\"/xl/worksheets/sheet1.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml\"/></Types>");
                Part(zip, "_rels/.rels", "<Relationships xmlns=\"" + PackageRel + "\"><Relationship Id=\"rId1\" Type=\"" +
                    DocRel + "/officeDocument\" Target=\"xl/workbook.xml\"/></Relationships>");
                Part(zip, "xl/workbook.xml", "<workbook xmlns=\"" + SheetNs + "\" xmlns:r=\"" + DocRel +
                    "\"><bookViews><workbookView/></bookViews><sheets><sheet name=\"검색 자료\" sheetId=\"1\" r:id=\"rId1\"/></sheets></workbook>");
                Part(zip, "xl/_rels/workbook.xml.rels", "<Relationships xmlns=\"" + PackageRel +
                    "\"><Relationship Id=\"rId1\" Type=\"" + DocRel + "/worksheet\" Target=\"worksheets/sheet1.xml\"/></Relationships>");
                using (Stream stream = zip.CreateEntry("xl/worksheets/sheet1.xml").Open())
                using (XmlWriter writer = XmlWriter.Create(stream)) {
                    writer.WriteStartElement("worksheet", SheetNs);
                    writer.WriteStartElement("sheetViews", SheetNs);
                    writer.WriteStartElement("sheetView", SheetNs);
                    writer.WriteAttributeString("workbookViewId", "0");
                    writer.WriteStartElement("pane", SheetNs);
                    writer.WriteAttributeString("ySplit", "1");
                    writer.WriteAttributeString("topLeftCell", "A2");
                    writer.WriteAttributeString("activePane", "bottomLeft");
                    writer.WriteAttributeString("state", "frozen");
                    writer.WriteEndElement();
                    writer.WriteEndElement();
                    writer.WriteEndElement();
                    writer.WriteStartElement("cols", SheetNs);
                    int[] widths = { 10, 12, 24, 32, 44, 12, 22, 16, 72 };
                    for (int col = 0; col < widths.Length; col++) {
                        writer.WriteStartElement("col", SheetNs);
                        writer.WriteAttributeString("min", (col + 1).ToString());
                        writer.WriteAttributeString("max", (col + 1).ToString());
                        writer.WriteAttributeString("width", widths[col].ToString());
                        writer.WriteAttributeString("customWidth", "1");
                        writer.WriteEndElement();
                    }
                    writer.WriteEndElement();
                    writer.WriteStartElement("sheetData", SheetNs);
                    Row(writer, "연도", "구분", "발주처·부서", "사업명", "이름", "종류", "수정일", "크기(바이트)", "전체 경로");
                    foreach (SsEntry e in entries) {
                        Row(writer, e.Year, e.Category, e.Org, e.Project, e.Name,
                            e.IsDir ? "폴더" : System.IO.Path.GetExtension(e.Name).TrimStart('.').ToUpperInvariant(),
                            e.Modified == DateTime.MinValue ? "" : e.Modified.ToString("yyyy-MM-dd HH:mm"),
                            e.IsDir ? "" : e.Size.ToString(), e.Path);
                    }
                    writer.WriteEndElement();
                    writer.WriteStartElement("autoFilter", SheetNs);
                    writer.WriteAttributeString("ref", "A1:I" + (entries.Length + 1));
                    writer.WriteEndElement();
                    writer.WriteEndElement();
                }
            }
            if (File.Exists(path)) File.Replace(temporary, path, null);
            else File.Move(temporary, path);
        } finally {
            if (File.Exists(temporary)) File.Delete(temporary);
        }
    }
}

'@
Add-Type -TypeDefinition $engine -Language CSharp -ReferencedAssemblies System.Windows.Forms,System.IO.Compression,System.Xml -ErrorAction Stop

# ---------- 도우미 ----------
function Format-Size([long]$b) {
    if ($b -ge 1GB) { return ('{0:N1} GB' -f ($b / 1GB)) }
    if ($b -ge 1MB) { return ('{0:N1} MB' -f ($b / 1MB)) }
    if ($b -ge 1KB) { return ('{0:N0} KB' -f ($b / 1KB)) }
    return "$b B"
}
function Get-Kind([bool]$isDir, [string]$name) {
    if ($isDir) { return '폴더' }
    $ext = [IO.Path]::GetExtension($name)
    if ($ext) { return $ext.TrimStart('.').ToUpper() }
    return '파일'
}
function Open-Item([string]$path, [bool]$isDir) {
    try {
        if ($isDir) { Start-Process explorer.exe -ArgumentList "`"$path`"" }
        else { Start-Process -FilePath $path }
    } catch { [System.Windows.Forms.MessageBox]::Show("열 수 없습니다.`n$path`n`n$($_.Exception.Message)", '오류') | Out-Null }
}
function Reveal-Item([string]$path) {
    Start-Process explorer.exe -ArgumentList "/select,`"$path`""
}
function Save-Setting { Set-Content -Path $SettingPath -Value $txtRoot.Text.Trim() -Encoding UTF8 }

# ---------- 화면 구성 ----------
$font = New-Object System.Drawing.Font('맑은 고딕', 9.5)
$form = New-Object System.Windows.Forms.Form
$form.Text = '서버 자료 검색기'
$form.Size = New-Object System.Drawing.Size(1200, 800)
$form.StartPosition = 'CenterScreen'
$form.Font = $font
$form.KeyPreview = $true

# 상단 1행: 검색 위치
$pTop = New-Object System.Windows.Forms.TableLayoutPanel
$pTop.Dock = 'Top'; $pTop.Height = 114; $pTop.ColumnCount = 6; $pTop.RowCount = 3
$pTop.Padding = New-Object System.Windows.Forms.Padding(6)
[void]$pTop.RowStyles.Add((New-Object System.Windows.Forms.RowStyle('Percent', 50)))
[void]$pTop.RowStyles.Add((New-Object System.Windows.Forms.RowStyle('Percent', 50)))
[void]$pTop.RowStyles.Add((New-Object System.Windows.Forms.RowStyle('Absolute', 34)))
[void]$pTop.ColumnStyles.Add((New-Object System.Windows.Forms.ColumnStyle('Absolute', 80)))
[void]$pTop.ColumnStyles.Add((New-Object System.Windows.Forms.ColumnStyle('Percent', 100)))
[void]$pTop.ColumnStyles.Add((New-Object System.Windows.Forms.ColumnStyle('Absolute', 110)))
[void]$pTop.ColumnStyles.Add((New-Object System.Windows.Forms.ColumnStyle('Absolute', 110)))
[void]$pTop.ColumnStyles.Add((New-Object System.Windows.Forms.ColumnStyle('Absolute', 130)))
[void]$pTop.ColumnStyles.Add((New-Object System.Windows.Forms.ColumnStyle('Absolute', 150)))

$lblRoot = New-Object System.Windows.Forms.Label
$lblRoot.Text = '검색 위치'; $lblRoot.Dock = 'Fill'; $lblRoot.TextAlign = 'MiddleLeft'
$txtRoot = New-Object System.Windows.Forms.TextBox
$txtRoot.Dock = 'Fill'
$btnBrowse = New-Object System.Windows.Forms.Button
$btnBrowse.Text = '위치 변경...'; $btnBrowse.Dock = 'Fill'
$btnBuild = New-Object System.Windows.Forms.Button
$btnBuild.Text = '목록 새로고침'; $btnBuild.Dock = 'Fill'
$lblBuilt = New-Object System.Windows.Forms.Label
$lblBuilt.Dock = 'Fill'; $lblBuilt.TextAlign = 'MiddleLeft'; $lblBuilt.ForeColor = [System.Drawing.Color]::DimGray

$lblSearch = New-Object System.Windows.Forms.Label
$lblSearch.Text = '검색어'; $lblSearch.Dock = 'Fill'; $lblSearch.TextAlign = 'MiddleLeft'
$lblSearch.Font = New-Object System.Drawing.Font('맑은 고딕', 10, [System.Drawing.FontStyle]::Bold)
$txtSearch = New-Object System.Windows.Forms.TextBox
$txtSearch.Dock = 'Fill'
$txtSearch.Font = New-Object System.Drawing.Font('맑은 고딕', 12)
$cbMode = New-Object System.Windows.Forms.ComboBox
$cbMode.DropDownStyle = 'DropDownList'; $cbMode.Dock = 'Fill'
[void]$cbMode.Items.AddRange(@('전체', '폴더만', '파일만'))
$cbMode.SelectedIndex = 0
$cbYear = New-Object System.Windows.Forms.ComboBox
$cbYear.DropDownStyle = 'DropDownList'; $cbYear.Dock = 'Fill'
[void]$cbYear.Items.Add('전체 연도'); $cbYear.SelectedIndex = 0
$chkPath = New-Object System.Windows.Forms.CheckBox
$chkPath.Text = '상위 경로 포함'; $chkPath.Dock = 'Fill'
$btnSearch = New-Object System.Windows.Forms.Button
$btnSearch.Text = '검색'; $btnSearch.Dock = 'Fill'

$pTop.Controls.Add($lblRoot, 0, 0);   $pTop.Controls.Add($txtRoot, 1, 0); $pTop.SetColumnSpan($txtRoot, 2)
$pTop.Controls.Add($btnBrowse, 3, 0); $pTop.Controls.Add($btnBuild, 4, 0); $pTop.Controls.Add($lblBuilt, 5, 0)
$pTop.Controls.Add($lblSearch, 0, 1); $pTop.Controls.Add($txtSearch, 1, 1)
$pTop.Controls.Add($cbYear, 2, 1);    $pTop.Controls.Add($cbMode, 3, 1)
$pTop.Controls.Add($chkPath, 4, 1);   $pTop.Controls.Add($btnSearch, 5, 1)

$scopePanel = New-Object System.Windows.Forms.TableLayoutPanel
$scopePanel.Dock = 'Fill'; $scopePanel.ColumnCount = 6; $scopePanel.RowCount = 1
$scopePanel.Margin = New-Object System.Windows.Forms.Padding(0)
$scopeBoxes = @()
for ($i = 0; $i -lt 3; $i++) {
    [void]$scopePanel.ColumnStyles.Add((New-Object System.Windows.Forms.ColumnStyle('Absolute', 66)))
    [void]$scopePanel.ColumnStyles.Add((New-Object System.Windows.Forms.ColumnStyle('Percent', 33.33)))
    $label = New-Object System.Windows.Forms.Label
    $label.Text = @('대분류', '중분류', '소분류')[$i]
    $label.Dock = 'Fill'; $label.TextAlign = 'MiddleLeft'
    $combo = New-Object System.Windows.Forms.ComboBox
    $combo.Dock = 'Fill'; $combo.DropDownStyle = 'DropDownList'
    $scopePanel.Controls.Add($label, (2 * $i), 0)
    $scopePanel.Controls.Add($combo, (2 * $i + 1), 0)
    $scopeBoxes += $combo
}
$btnExcel = New-Object System.Windows.Forms.Button
$btnExcel.Text = '엑셀 / 취합 0개'; $btnExcel.Dock = 'Fill'
$pTop.Controls.Add($scopePanel, 0, 2); $pTop.SetColumnSpan($scopePanel, 5)
$pTop.Controls.Add($btnExcel, 5, 2)

# 결과 목록
function New-ListView {
    $l = New-Object System.Windows.Forms.ListView
    $l.View = 'Details'; $l.FullRowSelect = $true; $l.GridLines = $true
    $l.HideSelection = $false; $l.MultiSelect = $false; $l.Dock = 'Fill'
    return $l
}
$lv = New-ListView
$lv.MultiSelect = $true
[void]$lv.Columns.Add('연도', 55)
[void]$lv.Columns.Add('구분', 60)
[void]$lv.Columns.Add('발주처·부서', 170)
[void]$lv.Columns.Add('사업명', 300)
[void]$lv.Columns.Add('이름', 260)
[void]$lv.Columns.Add('종류', 55)
[void]$lv.Columns.Add('수정일', 120)
[void]$lv.Columns.Add('크기', 75)
[void]$lv.Columns.Add('위치', 400)
$script:Sorter = New-Object SsSorter
$script:Sorter.SizeColumn = 7
$lv.add_ColumnClick({
    if ($script:Sorter.Column -eq $_.Column -and $lv.ListViewItemSorter) { $script:Sorter.Asc = -not $script:Sorter.Asc }
    else { $script:Sorter.Column = $_.Column; $script:Sorter.Asc = ($_.Column -ne 0 -and $_.Column -ne 6) }  # 연도·수정일은 최신순부터
    $lv.ListViewItemSorter = $script:Sorter
    $lv.Sort()
})

# 미리보기(폴더 내용)
$pvPanel = New-Object System.Windows.Forms.Panel
$pvPanel.Dock = 'Fill'
$pvBar = New-Object System.Windows.Forms.TableLayoutPanel
$pvBar.Dock = 'Top'; $pvBar.Height = 34; $pvBar.ColumnCount = 3
[void]$pvBar.ColumnStyles.Add((New-Object System.Windows.Forms.ColumnStyle('Absolute', 90)))
[void]$pvBar.ColumnStyles.Add((New-Object System.Windows.Forms.ColumnStyle('Percent', 100)))
[void]$pvBar.ColumnStyles.Add((New-Object System.Windows.Forms.ColumnStyle('Absolute', 130)))
$btnUp = New-Object System.Windows.Forms.Button
$btnUp.Text = '▲ 상위 폴더'; $btnUp.Dock = 'Fill'
$lblPv = New-Object System.Windows.Forms.Label
$lblPv.Dock = 'Fill'; $lblPv.TextAlign = 'MiddleLeft'; $lblPv.Text = '  결과를 클릭하면 폴더 내용이 여기에 표시됩니다.'
$lblPv.Font = New-Object System.Drawing.Font('맑은 고딕', 9.5, [System.Drawing.FontStyle]::Bold)
$btnPvOpen = New-Object System.Windows.Forms.Button
$btnPvOpen.Text = '탐색기로 열기'; $btnPvOpen.Dock = 'Fill'
$pvBar.Controls.Add($btnUp, 0, 0); $pvBar.Controls.Add($lblPv, 1, 0); $pvBar.Controls.Add($btnPvOpen, 2, 0)
$lvPv = New-ListView
$lvPv.MultiSelect = $true
[void]$lvPv.Columns.Add('이름', 450)
[void]$lvPv.Columns.Add('종류', 60)
[void]$lvPv.Columns.Add('수정일', 130)
[void]$lvPv.Columns.Add('크기', 90)
$pvPanel.Controls.Add($lvPv); $pvPanel.Controls.Add($pvBar)

$split = New-Object System.Windows.Forms.SplitContainer
$split.Dock = 'Fill'; $split.Orientation = 'Horizontal'
$split.Panel1.Controls.Add($lv)
$split.Panel2.Controls.Add($pvPanel)

$status = New-Object System.Windows.Forms.StatusStrip
$stLabel = New-Object System.Windows.Forms.ToolStripStatusLabel
$stLabel.Spring = $true; $stLabel.TextAlign = 'MiddleLeft'
[void]$status.Items.Add($stLabel)

$form.Controls.Add($split)
$form.Controls.Add($pTop)
$form.Controls.Add($status)

# 우클릭 메뉴 (두 목록 공용)
$ctx = New-Object System.Windows.Forms.ContextMenuStrip
$miOpen   = $ctx.Items.Add('열기')
$miReveal = $ctx.Items.Add('탐색기에서 위치 보기')
$miCopy   = $ctx.Items.Add('경로 복사')
$miCollect = $ctx.Items.Add('선택 항목을 엑셀 취합에 담기')
$miCollect.add_Click({
    if ($ctx.SourceControl) { Add-ToCollection $ctx.SourceControl.SelectedItems }
})
$lv.ContextMenuStrip = $ctx
$lvPv.ContextMenuStrip = $ctx
function Get-CtxEntry {
    $src = $ctx.SourceControl
    if ($src -and $src.SelectedItems.Count -gt 0) { return $src.SelectedItems[0].Tag }
    return $null
}
$miOpen.add_Click({ $e = Get-CtxEntry; if ($e) { Open-Item $e.Path $e.IsDir } })
$miReveal.add_Click({ $e = Get-CtxEntry; if ($e) { Reveal-Item $e.Path } })
$miCopy.add_Click({ $e = Get-CtxEntry; if ($e) { [System.Windows.Forms.Clipboard]::SetText($e.Path); $stLabel.Text = "경로 복사됨: $($e.Path)" } })

# ---------- 동작 ----------
$script:PvPath = $null
$script:LastInfo = ''


function Set-FolderChoices($combo, [string]$parent) {
    $previous = [string]$combo.SelectedItem
    $combo.BeginUpdate()
    try {
        $combo.Items.Clear()
        [void]$combo.Items.Add('(전체)')
        if ($parent) {
            foreach ($name in [SsIndex]::ChildFolders($parent)) { [void]$combo.Items.Add($name) }
        }
        $combo.SelectedIndex = [Math]::Max(0, $combo.Items.IndexOf($previous))
        $combo.Enabled = $combo.Items.Count -gt 1
    } finally { $combo.EndUpdate() }
}

function Update-FolderChoices {
    if ($script:UpdatingScopes) { return }
    $script:UpdatingScopes = $true
    try {
        $parent = [SsIndex]::Root
        foreach ($combo in $scopeBoxes) {
            Set-FolderChoices $combo $parent
            if ($combo.SelectedIndex -gt 0) { $parent = [IO.Path]::Combine($parent, [string]$combo.SelectedItem) }
            else { $parent = '' }
        }
    } finally { $script:UpdatingScopes = $false }
}

function Get-ScopePath {
    $path = [SsIndex]::Root
    $selected = $false
    foreach ($combo in $scopeBoxes) {
        if ($combo.SelectedIndex -le 0) { break }
        $path = [IO.Path]::Combine($path, [string]$combo.SelectedItem)
        $selected = $true
    }
    if ($selected) { return $path }
    return ''
}

function Update-CollectionLabel {
    $btnExcel.Text = "엑셀 / 취합 $($script:Collection.Count)개"
}

function Add-ToCollection($items) {
    foreach ($item in $items) { $script:Collection[$item.Tag.Path] = $item.Tag }
    Update-CollectionLabel
    $stLabel.Text = "취합 목록에 $($script:Collection.Count)개가 있습니다."
}

function Save-Excel($entries) {
    if ($entries.Count -eq 0) {
        $stLabel.Text = '저장할 항목이 없습니다.'
        return
    }
    $dialog = New-Object System.Windows.Forms.SaveFileDialog
    $dialog.Filter = 'Excel 통합 문서 (*.xlsx)|*.xlsx'
    $dialog.DefaultExt = 'xlsx'
    $dialog.FileName = 'ServerSearch_' + (Get-Date -Format 'yyyyMMdd_HHmmss') + '.xlsx'
    try {
        if ($dialog.ShowDialog($form) -ne 'OK') { return }
        [SsWorkbook]::Write($dialog.FileName, [SsEntry[]]@($entries))
        $stLabel.Text = "엑셀 저장 완료 ($($entries.Count)개)  $($dialog.FileName)"
    } catch {
        [void][System.Windows.Forms.MessageBox]::Show($_.Exception.Message, '엑셀 저장 오류')
    } finally { $dialog.Dispose() }
}

function Show-Collection {
    $dialog = New-Object System.Windows.Forms.Form
    $dialog.Text = '엑셀 취합 목록'
    $dialog.Size = New-Object System.Drawing.Size(850, 460)
    $dialog.StartPosition = 'CenterParent'
    $dialog.Font = $font
    $list = New-ListView
    $list.MultiSelect = $true
    [void]$list.Columns.Add('이름', 230)
    [void]$list.Columns.Add('전체 경로', 570)
    foreach ($entry in ($script:Collection.Values | Sort-Object Path)) {
        $row = New-Object System.Windows.Forms.ListViewItem($entry.Name)
        [void]$row.SubItems.Add($entry.Path)
        $row.Tag = $entry
        [void]$list.Items.Add($row)
    }
    $actions = New-Object System.Windows.Forms.FlowLayoutPanel
    $actions.Dock = 'Bottom'; $actions.Height = 42
    $remove = New-Object System.Windows.Forms.Button
    $remove.Text = '선택 항목 빼기'; $remove.AutoSize = $true
    $save = New-Object System.Windows.Forms.Button
    $save.Text = '취합 목록 엑셀 저장'; $save.AutoSize = $true
    $actions.Controls.AddRange(@($remove, $save))
    $dialog.Controls.Add($list)
    $dialog.Controls.Add($actions)
    $remove.add_Click({
        foreach ($row in @($list.SelectedItems)) {
            [void]$script:Collection.Remove($row.Tag.Path)
            $list.Items.Remove($row)
        }
        Update-CollectionLabel
    })
    $save.add_Click({ Save-Excel @($script:Collection.Values | Sort-Object Path) })
    try { [void]$dialog.ShowDialog($form) } finally { $dialog.Dispose() }
}

$script:Collection = New-Object 'System.Collections.Generic.Dictionary[string,SsEntry]' ([StringComparer]::OrdinalIgnoreCase)
$excelMenu = New-Object System.Windows.Forms.ContextMenuStrip
$miExport = $excelMenu.Items.Add('현재 검색 결과 전체 저장')
$miSelected = $excelMenu.Items.Add('선택한 검색 결과 저장')
$miReview = $excelMenu.Items.Add('취합 목록 보기 / 저장')
$btnExcel.add_Click({
    $miSelected.Enabled = $lv.SelectedItems.Count -gt 0
    $excelMenu.Show($btnExcel, (New-Object System.Drawing.Point(0, $btnExcel.Height)))
})
$miExport.add_Click({
    $searchTimer.Stop()
    $total = 0
    $year = if ($cbYear.SelectedIndex -gt 0) { [string]$cbYear.SelectedItem } else { '' }
    $entries = [SsIndex]::Search($txtSearch.Text.Trim(), $cbMode.SelectedIndex, $chkPath.Checked,
        $year, (Get-ScopePath), 1048575, [ref]$total)
    if ($total -gt 1048575) { $stLabel.Text = '엑셀 행 한도를 초과했습니다. 검색 범위를 좁혀 주세요.'; return }
    Save-Excel $entries
})
$miSelected.add_Click({ Save-Excel @($lv.SelectedItems | ForEach-Object { $_.Tag }) })
$miReview.add_Click({ Show-Collection })

function Update-YearList {
    $cur = [string]$cbYear.SelectedItem
    $cbYear.Items.Clear()
    [void]$cbYear.Items.Add('전체 연도')
    foreach ($y in [SsIndex]::GetYears()) { [void]$cbYear.Items.Add($y) }
    $idx = $cbYear.Items.IndexOf($cur)
    $cbYear.SelectedIndex = [Math]::Max(0, $idx)
}

function Update-BuiltLabel {
    Update-FolderChoices
    Update-YearList
    $n = [SsIndex]::Entries.Count
    if ($n -gt 0) {
        $lblBuilt.Text = ('{0:N0}개 / {1:MM-dd HH:mm} 기준' -f $n, [SsIndex]::BuiltAt)
    } else { $lblBuilt.Text = '목록 없음' }
}

function Do-Search {
    $q = $txtSearch.Text.Trim()
    $lv.BeginUpdate()
    $lv.ListViewItemSorter = $null
    $lv.Items.Clear()
    $scope = Get-ScopePath
    if ($q.Length -eq 0 -and -not $scope) { $lv.EndUpdate(); $stLabel.Text = '사업명, 회사명, 파일명 등을 입력하세요. 띄어쓰기로 여러 단어를 넣으면 모두 포함된 항목만 찾습니다.'; return }
    if ([SsIndex]::Entries.Count -eq 0) { $lv.EndUpdate(); $stLabel.Text = '목록이 없습니다. [목록 새로고침]을 먼저 눌러주세요.'; return }
    $total = 0
    $year = if ($cbYear.SelectedIndex -gt 0) { [string]$cbYear.SelectedItem } else { '' }
    $res = [SsIndex]::Search($q, $cbMode.SelectedIndex, $chkPath.Checked, $year, $scope, $MaxResults, [ref]$total)
    foreach ($e in $res) {
        $it = New-Object System.Windows.Forms.ListViewItem($e.Year)
        [void]$it.SubItems.Add($e.Category)
        [void]$it.SubItems.Add($e.Org)
        [void]$it.SubItems.Add($e.Project)
        [void]$it.SubItems.Add($e.Name)
        [void]$it.SubItems.Add((Get-Kind $e.IsDir $e.Name))
        [void]$it.SubItems.Add($e.Modified.ToString('yyyy-MM-dd HH:mm'))
        [void]$it.SubItems.Add($(if ($e.IsDir) { '' } else { Format-Size $e.Size }))
        [void]$it.SubItems.Add([IO.Path]::GetDirectoryName($e.Path))
        $it.Tag = $e
        if ($e.IsDir) { $it.ForeColor = [System.Drawing.Color]::FromArgb(0, 70, 160) }
        [void]$lv.Items.Add($it)
    }
    $lv.EndUpdate()
    $msg = "검색 결과 {0:N0}개" -f $total
    if ($total -gt $MaxResults) { $msg += " (상위 {0:N0}개만 표시 — 검색어를 더 구체적으로 입력하세요)" -f $MaxResults }
    $stLabel.Text = $msg
}

function Show-Folder([string]$path, [string]$selectName) {
    $lvPv.BeginUpdate(); $lvPv.Items.Clear()
    try {
        $di = New-Object System.IO.DirectoryInfo($path)
        $items = $di.GetFileSystemInfos() | Where-Object { $_.Name -notlike '~$*' -and $_.Name -notin @('Thumbs.db', 'desktop.ini') } |
            Sort-Object @{ Expression = { -not ($_ -is [System.IO.DirectoryInfo]) } }, Name
        foreach ($f in $items) {
            $isDir = $f -is [System.IO.DirectoryInfo]
            $e = New-Object SsEntry
            $e.IsDir = $isDir; $e.Path = $f.FullName; $e.Name = $f.Name; $e.Modified = $f.LastWriteTime
            if (-not $isDir) { $e.Size = $f.Length }
            $root = [SsIndex]::Root
            if ($root -and $e.Path.StartsWith($root.TrimEnd('\') + '\', [StringComparison]::OrdinalIgnoreCase)) {
                [SsIndex]::Analyze($e, $root)
            }
            $it = New-Object System.Windows.Forms.ListViewItem($f.Name)
            [void]$it.SubItems.Add((Get-Kind $isDir $f.Name))
            [void]$it.SubItems.Add($f.LastWriteTime.ToString('yyyy-MM-dd HH:mm'))
            [void]$it.SubItems.Add($(if ($isDir) { '' } else { Format-Size $f.Length }))
            $it.Tag = $e
            if ($isDir) { $it.ForeColor = [System.Drawing.Color]::FromArgb(0, 70, 160) }
            [void]$lvPv.Items.Add($it)
            if ($selectName -and $f.Name -eq $selectName) { $it.Selected = $true; $it.EnsureVisible() }
        }
        $script:PvPath = $path
        $lblPv.Text = "  $path   ($($lvPv.Items.Count)개)"
    } catch {
        $lblPv.Text = "  열 수 없음: $path"
    }
    $lvPv.EndUpdate()
}

function Start-Build {
    $root = $txtRoot.Text.Trim().TrimEnd('\')
    if ($root -match '^[A-Za-z]:$') { $root += '\' }
    if (-not (Test-Path -LiteralPath $root -PathType Container)) {
        [System.Windows.Forms.MessageBox]::Show("검색 위치를 찾을 수 없습니다.`n$root`n`nRaiDrive 연결(Z: 드라이브)을 확인해 주세요.", '확인') | Out-Null
        return
    }
    $txtRoot.Text = $root
    Save-Setting
    [SsIndex]::StartBuild($root, $IndexPath)
    $btnBuild.Text = '중지'
    $btnBrowse.Enabled = $false
    $progressTimer.Start()
}

$progressTimer = New-Object System.Windows.Forms.Timer
$progressTimer.Interval = 500
$progressTimer.add_Tick({
    if ([SsIndex]::Building) {
        $stLabel.Text = ('목록 만드는 중... {0:N0}개 확인  |  {1}' -f [SsIndex]::ScanCount, [SsIndex]::CurrentDir)
        $form.Text = ('서버 자료 검색기 - 목록 작성 중 ({0:N0})' -f [SsIndex]::ScanCount)
    } else {
        $progressTimer.Stop()
        $btnBuild.Text = '목록 새로고침'
        $btnBrowse.Enabled = $true
        $form.Text = '서버 자료 검색기'
        Update-BuiltLabel
        if ([SsIndex]::LastError) { $stLabel.Text = "오류: " + [SsIndex]::LastError }
        elseif ([SsIndex]::Cancel) { $stLabel.Text = '목록 작성을 중지했습니다. (이전 목록 유지)' }
        else {
            $stLabel.Text = ('목록 작성 완료: {0:N0}개 (접근 못한 폴더 {1}개)' -f [SsIndex]::Entries.Count, [SsIndex]::ErrorCount)
            if ($txtSearch.Text.Trim() -or (Get-ScopePath)) { Do-Search }
        }
    }
})

$searchTimer = New-Object System.Windows.Forms.Timer
$searchTimer.Interval = 350
$searchTimer.add_Tick({ $searchTimer.Stop(); Do-Search })

# 이벤트 연결
$txtSearch.add_TextChanged({ $searchTimer.Stop(); $searchTimer.Start() })
$txtSearch.add_KeyDown({ if ($_.KeyCode -eq 'Enter') { $_.SuppressKeyPress = $true; $searchTimer.Stop(); Do-Search } })
$btnSearch.add_Click({ Do-Search })
foreach ($combo in $scopeBoxes) {
    $combo.add_SelectedIndexChanged({
        param($sender, $eventArgs)
        if (-not $script:UpdatingScopes) {
            $script:UpdatingScopes = $true
            try {
                $parent = [SsIndex]::Root
                $reset = $false
                foreach ($box in $scopeBoxes) {
                    if ($reset) {
                        if ($box.Items.Count -gt 0) { $box.SelectedIndex = 0 }
                        Set-FolderChoices $box $parent
                    }
                    if ($box.SelectedIndex -gt 0) { $parent = [IO.Path]::Combine($parent, [string]$box.SelectedItem) }
                    else { $parent = '' }
                    if ([object]::ReferenceEquals($box, $sender)) { $reset = $true }
                }
            } finally { $script:UpdatingScopes = $false }
            $searchTimer.Stop(); $searchTimer.Start()
        }
    })
}
$cbMode.add_SelectedIndexChanged({ Do-Search })
$cbYear.add_SelectedIndexChanged({ Do-Search })
$chkPath.add_CheckedChanged({ Do-Search })

$btnBuild.add_Click({
    if ([SsIndex]::Building) { [SsIndex]::Cancel = $true } else { Start-Build }
})
$btnBrowse.add_Click({
    $dlg = New-Object System.Windows.Forms.FolderBrowserDialog
    $dlg.Description = '검색할 최상위 폴더를 선택하세요'
    if (Test-Path -LiteralPath $txtRoot.Text) { $dlg.SelectedPath = $txtRoot.Text }
    if ($dlg.ShowDialog() -eq 'OK') {
        $txtRoot.Text = $dlg.SelectedPath
        Save-Setting
        $r = [System.Windows.Forms.MessageBox]::Show('검색 위치가 바뀌었습니다. 지금 목록을 새로 만들까요?', '목록 새로고침', 'YesNo')
        if ($r -eq 'Yes') { Start-Build }
    }
})

$lv.add_SelectedIndexChanged({
    if ($lv.SelectedItems.Count -ne 1) { return }
    $e = $lv.SelectedItems[0].Tag
    if ($e.IsDir) { Show-Folder $e.Path $null }
    else { Show-Folder ([IO.Path]::GetDirectoryName($e.Path)) $e.Name }
})
$lv.add_DoubleClick({
    if ($lv.SelectedItems.Count -gt 0) { $e = $lv.SelectedItems[0].Tag; Open-Item $e.Path $e.IsDir }
})
$lvPv.add_DoubleClick({
    if ($lvPv.SelectedItems.Count -eq 0) { return }
    $e = $lvPv.SelectedItems[0].Tag
    if ($e.IsDir) { Show-Folder $e.Path $null } else { Open-Item $e.Path $false }
})
$lvPv.add_KeyDown({
    if ($_.KeyCode -eq 'Back' -and $script:PvPath) { $btnUp.PerformClick() }
    elseif ($_.KeyCode -eq 'Enter' -and $lvPv.SelectedItems.Count -gt 0) {
        $e = $lvPv.SelectedItems[0].Tag
        if ($e.IsDir) { Show-Folder $e.Path $null } else { Open-Item $e.Path $false }
    }
})
$btnUp.add_Click({
    if (-not $script:PvPath) { return }
    $parent = [IO.Path]::GetDirectoryName($script:PvPath.TrimEnd('\'))
    if ($parent) { Show-Folder $parent ([IO.Path]::GetFileName($script:PvPath.TrimEnd('\'))) }
})
$btnPvOpen.add_Click({ if ($script:PvPath) { Open-Item $script:PvPath $true } })

$form.add_KeyDown({
    if ($_.Control -and $_.KeyCode -eq 'F') { $txtSearch.Focus(); $txtSearch.SelectAll() }
    if ($_.KeyCode -eq 'F5' -and -not [SsIndex]::Building) { Start-Build }
})

# ---------- 웹 링크로 받은 검색 적용 ----------
function Show-Front {
    if ($form.WindowState -eq 'Minimized') { $form.WindowState = 'Normal' }
    $form.TopMost = $true; $form.Activate(); $form.TopMost = $false
}
function Apply-LinkRequest($req) {
    if (-not $req) { return }
    $note = ''
    $root = [SsIndex]::Root
    if ($root) {
        $rel = ''
        if ($req.path) {
            # 드라이브 문자는 PC마다 다를 수 있어(Z:, W: 등) 빼고 비교
            $a = $req.path.TrimEnd('\'); $b = $root.TrimEnd('\')
            if ($a -match '^[A-Za-z]:') { $a = $a.Substring(2) }
            if ($b -match '^[A-Za-z]:') { $b = $b.Substring(2) }
            if ($a -eq '' -or $a -ieq $b -or $b.StartsWith($a + '\', [StringComparison]::OrdinalIgnoreCase)) { $rel = '' }
            elseif ($a.StartsWith($b + '\', [StringComparison]::OrdinalIgnoreCase)) { $rel = $a.Substring($b.Length + 1) }
            else { $note = "   ※ 웹에서 고른 범위($($req.path))가 지금 검색 위치($root) 밖이라 전체에서 찾았습니다." }
        }
        $segs = @($rel.Split([char[]]'\') | Where-Object { $_ })
        $script:UpdatingScopes = $true
        try {
            $parent = $root
            for ($i = 0; $i -lt $scopeBoxes.Count; $i++) {
                $box = $scopeBoxes[$i]
                Set-FolderChoices $box $parent
                $idx = -1
                if ($parent -and $i -lt $segs.Count) { $idx = $box.Items.IndexOf($segs[$i]) }
                if ($idx -gt 0) { $box.SelectedIndex = $idx; $parent = [IO.Path]::Combine($parent, $segs[$i]) }
                else {
                    if ($box.Items.Count -gt 0) { $box.SelectedIndex = 0 }
                    if ($parent -and $i -lt $segs.Count -and -not $note) { $note = "   ※ '$($segs[$i])' 폴더가 목록에 없어 위 단계까지만 범위를 정했습니다." }
                    $parent = ''
                }
            }
        } finally { $script:UpdatingScopes = $false }
    }
    $txtSearch.Text = $req.q
    $searchTimer.Stop()
    if ([SsIndex]::Entries.Count -gt 0 -and -not [SsIndex]::Building) { Do-Search }
    if ($note) { $stLabel.Text += $note }
    $txtSearch.Focus(); $txtSearch.SelectAll()
}
$reqTimer = New-Object System.Windows.Forms.Timer
$reqTimer.Interval = 700
$reqTimer.add_Tick({
    if (-not (Test-Path -LiteralPath $RequestPath)) { return }
    try { $lines = @(Get-Content -LiteralPath $RequestPath -Encoding UTF8); Remove-Item -LiteralPath $RequestPath -Force } catch { return }
    Show-Front
    $q = if ($lines.Count -gt 0) { ([string]$lines[0]).Trim() } else { '' }
    $p = if ($lines.Count -gt 1) { ([string]$lines[1]).Trim() } else { '' }
    if ($q -or $p) { Apply-LinkRequest @{ q = $q; path = $p } }
})

$form.add_Shown({
    $split.SplitterDistance = [int]($split.Height * 0.55)
    $root = $DefaultRoot
    $hasSetting = $false
    if (Test-Path $SettingPath) { $s = (Get-Content $SettingPath -Encoding UTF8 -TotalCount 1); if ($s) { $root = $s.Trim(); $hasSetting = $true } }
    # 처음 실행이고 VISION OS 가 부서 폴더를 알려 줬으면 그 부서 폴더에서 시작 (직접 고른 위치가 있으면 그대로)
    if (-not $hasSetting -and $LinkReq -and $LinkReq.dept) { $root = 'Z:\' + $LinkReq.dept }
    # 드라이브 문자가 사람마다 다를 수 있으므로(Z:, W:, Y: 등) 자동으로 찾기
    if (-not (Test-Path -LiteralPath $root)) {
        $sub = if ($root.Length -gt 3) { $root.Substring(3) } else { $DefaultRoot.Substring(3) }   # 예: '02.영업본부'
        $found = $null
        foreach ($d in [System.IO.DriveInfo]::GetDrives()) {
            $cand = Join-Path $d.Name $sub
            if (Test-Path -LiteralPath $cand) { $found = $cand; break }
        }
        if ($found) {
            $root = $found
        } else {
            [System.Windows.Forms.MessageBox]::Show("'$sub' 폴더를 찾지 못했습니다.`n회사 서버(RaiDrive) 드라이브에서 검색할 폴더를 직접 선택해 주세요.", '검색 위치 선택') | Out-Null
            $dlg = New-Object System.Windows.Forms.FolderBrowserDialog
            $dlg.Description = '검색할 최상위 폴더를 선택하세요 (예: W:\02.영업본부)'
            if ($dlg.ShowDialog() -eq 'OK') { $root = $dlg.SelectedPath }
        }
        $txtRoot.Text = $root
        Save-Setting
    }
    $txtRoot.Text = $root
    $loaded = $false
    try { $loaded = [SsIndex]::Load($IndexPath) } catch { $loaded = $false }
    if ($loaded -and [SsIndex]::Root.TrimEnd('\') -ieq $root.TrimEnd('\')) {
        Update-BuiltLabel
        $days = ((Get-Date) - [SsIndex]::BuiltAt).TotalDays
        $stLabel.Text = '검색어를 입력하세요. (예: 평택시청 / 안성천 현장실사)'
        if ($days -ge 7) { $stLabel.Text += ('   ※ 목록이 {0:N0}일 전 기준입니다. 새 자료가 안 보이면 [목록 새로고침]을 누르세요.' -f $days) }
    } else {
        [SsIndex]::Entries = New-Object 'System.Collections.Generic.List[SsEntry]'
        [SsIndex]::Root = ''
        Update-BuiltLabel
        $r = [System.Windows.Forms.MessageBox]::Show("처음 실행입니다.`n`n'$root' 안의 폴더·파일 목록을 만들어야 검색할 수 있습니다.`n서버 용량에 따라 수 분~수십 분 걸릴 수 있으며, 그동안 다른 작업은 계속하셔도 됩니다.`n`n지금 시작할까요?", '목록 만들기', 'YesNo')
        if ($r -eq 'Yes') { Start-Build }
    }
    $txtSearch.Focus()
    if ($LinkReq) { Apply-LinkRequest $LinkReq }
    $reqTimer.Start()
})

try { [void]$form.ShowDialog() }
finally { $reqTimer.Stop(); try { $AppMutex.ReleaseMutex() } catch {}; $AppMutex.Dispose() }