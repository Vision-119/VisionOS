import type { ArtifactType } from "../sales/rules";

export type TextItem = { str: string; transform: number[]; width?: number; hasEOL?: boolean };

export type Parsed = {
  cno: string;
  cdate: string;
  name: string;
  client: string;
  contractor: string;
  due: string;
  cperson?: string;
  cphone?: string;
  warranty: string;
  type: ArtifactType | "";
};

/** PDF 글자 조각을 줄·공백 단위로 이어 붙인다. */
export function joinItems(items: TextItem[]): string {
  let s = "";
  let px: number | null = null;
  let py = 0;
  for (const t of items) {
    if (!("str" in t)) continue;
    const x = t.transform[4];
    const y = t.transform[5];
    const h = Math.abs(t.transform[3]) || 10;
    if (px !== null) {
      if (Math.abs(y - py) > h * 0.5) s += "\n";
      else if (x - px > h * 0.25 && !/\s$/.test(s) && !/^\s/.test(t.str)) s += " ";
    }
    s += t.str;
    px = x + (t.width || 0);
    py = y;
    if (t.hasEOL) {
      s += "\n";
      px = null;
    }
  }
  return s;
}

export function ymd(s: string): string {
  if (!s) return "";
  const m = s.replace(/\s/g, "").match(/(\d{4})[./-](\d{1,2})[./-](\d{1,2})/);
  return m ? `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}` : "";
}

export function isScanned(text: string): boolean {
  return text.replace(/\s/g, "").length < 20;
}

/** 글자 사이에 공백이 끼어도 맞도록 한 글자씩 \s* 로 잇는다. */
const L = (w: string) => w.split("").join("\\s*");
const DATE = "(\\d{4}[./-]\\s*\\d{1,2}[./-]\\s*\\d{1,2})";

export function parseContract(raw: string): Parsed {
  const T = raw.replace(/[ \t\u00a0]+/g, " ");
  const g = (re: RegExp, i = 1) => {
    const m = T.match(re);
    return m ? m[i].trim() : "";
  };
  const re = (s: string) => new RegExp(s);

  const cno =
    g(re(L("납품요구번호") + "\\s*:?\\s*([A-Z0-9][A-Z0-9-]{5,})")) ||
    g(re(L("계약번호") + "\\s*:?\\s*제?\\s*([A-Z0-9][A-Z0-9-]{5,})"));
  const cdate = ymd(
    g(re(L("납품요구일자") + "\\s*:?\\s*" + DATE)) ||
      g(re("(?:" + L("계약일자") + "|" + L("계약일") + "|" + L("계약체결일") + ")\\s*:?\\s*" + DATE)),
  );
  const name =
    g(re(L("사업명") + "\\s*:\\s*(.+?)\\s+(?:" + L("순번") + "|" + L("순") + "\\s|\\n)")) ||
    g(re("(?:" + L("사업명") + "|" + L("공사명") + "|" + L("용역명") + "|" + L("계약건명") + ")\\s*:?\\s*([^\\n]+)"));
  const client =
    g(re(L("수요기관") + "\\s*:\\s*([^:\\n]+?)\\s+" + L("계약자"))) ||
    g(
      re(
        "(?:" + L("발주기관") + "|" + L("발주처") + "|" + L("수요기관") + ")\\s*:\\s*([^0-9:\\n][^:\\n]*?)(?:\\s{2,}|\\n|$)",
      ),
    );
  const contractor =
    g(re(L("계약자") + "\\s*:\\s*(\\S+(?:\\s\\S+)?)\\s+(?:" + L("수요기관") + "|" + L("대표자") + ")")) ||
    g(re("(?:" + L("계약상대자") + "|" + L("계약자") + "|" + L("상호") + ")\\s*:\\s*(\\S+)"));
  const due = ymd(
    g(/[\d,]+\.\d\s+[\d,]+\s+(\d{4}\/\d{1,2}\/\d{1,2})/) ||
      g(
        re(
          "(?:" +
            L("납품기한") + "|" + L("준공기한") + "|" + L("준공예정일") + "|" +
            L("계약기간") + "[^\\n]*?~|" + L("납기") +
            ")\\s*:?\\s*" + DATE,
        ),
      ),
  );
  const r: Parsed = { cno, cdate, name, client, contractor, due, warranty: "", type: "" };
  const cp = T.match(re(L("실수요부서") + "\\s*" + L("담당자") + "[^:]*:\\s*([^,\\n]+?)\\s*,\\s*([\\d-]{8,})"));
  if (cp) {
    r.cperson = cp[1].trim();
    r.cphone = cp[2];
  }
  r.warranty = g(re(L("하자담보책임기간") + "\\s*:\\s*(\\d+\\s*(?:년|개월))"));
  r.type = /납\s*품\s*요\s*구\s*서/.test(T)
    ? "proc"
    : /용\s*역/.test(name) || re(L("용역명")).test(T)
      ? "svc"
      : /공\s*사/.test(name) || re(L("공사명")).test(T)
        ? "cons"
        : "";
  return r;
}

/** PDF에서 글자만 읽는다. 브라우저 전용이며 파일은 어디에도 올리지 않는다. */
export async function pdfText(file: File): Promise<string> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
  const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  const out: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const tc = await page.getTextContent();
    out.push(joinItems(tc.items as unknown as TextItem[]));
  }
  return out.join("\n");
}
