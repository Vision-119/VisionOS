// 서버 검색 색인 올리기: 이 PC 의 서버 자료 검색기 목록(index.tsv)을 VISION OS DB(file_entry)에 올린다.
// VISION OS 홈 「서버 검색」 팝업이 이 표를 검색한다. (나중에 사내 서버 worker 가 이 일을 대신한다)
//
//   node tools/server-search/upload-index.mjs            올리기
//   node tools/server-search/upload-index.mjs --dry-run  DB 에 쓰지 않고 건수만 보기
//
// - 읽는 파일: %LOCALAPPDATA%\ServerSearch\index.tsv (검색기에서 [목록 새로고침]으로 만든 것)
// - 접속: web/.env.local 의 DATABASE_URL_SUPABASE 호스트 + db/.env.supabase 의 vos_worker 비밀번호
// - 개인폴더(99.개인폴더)와 민감한 이름(원가·수수료·단가·마진·급여·통장·계정·비밀번호·주민·신분증·개인정보)은 올리지 않는다.
// - 경로는 드라이브 글자를 뺀다 (Z:\02.영업본부\... → \02.영업본부\...).
// - 이번에 없던 항목은 지우지 않고 gone_at 을 찍는다 (검색에서 빠짐).

import { createReadStream, existsSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, "..", "..");
const require = createRequire(join(repo, "web", "package.json"));
const { Client } = require("pg");

const DRY = process.argv.includes("--dry-run");
const INDEX = join(process.env.LOCALAPPDATA ?? "", "ServerSearch", "index.tsv");
const BATCH = 2000;

const SKIP_DIR = /(^|\\)\d*\.?\s*개인폴더(\\|$)/;
const SENSITIVE = /원가|수수료|단가|마진|급여|통장|계정|비밀번호|주민|신분증|개인정보/;

// ---------- 경로 분류 (ServerSearch.ps1 의 C# Analyze 와 같은 규칙) ----------
const isDigit = (c) => c >= "0" && c <= "9";
function findYear(seg) {
  let k = seg.indexOf("년");
  while (k > 0) {
    let j = k;
    while (j > 0 && isDigit(seg[j - 1])) j--;
    const len = k - j;
    if (len === 4 && seg[j] === "2") return seg.slice(j, j + 4);
    if (len === 2) return "20" + seg.slice(j, j + 2);
    k = seg.indexOf("년", k + 1);
  }
  if (seg.length >= 4 && seg.startsWith("20") && isDigit(seg[2]) && isDigit(seg[3]) && (seg.length === 4 || !isDigit(seg[4]))) return seg.slice(0, 4);
  return null;
}
const isLetterCat = (seg) => seg.length >= 2 && /^[A-Za-z]$/.test(seg[0]) && ".)_".includes(seg[1]);
function isNumbered(seg) {
  let i = 0;
  while (i < seg.length && isDigit(seg[i])) i++;
  if (i === 0 || i > 3 || i >= seg.length) return false;
  return "._)-".includes(seg[i]);
}
function stripPrefix(seg) {
  let i = 0;
  while (i < seg.length && /[\p{L}\p{N}]/u.test(seg[i]) && i < 3) i++;
  if (i < seg.length && "._)-".includes(seg[i])) i++;
  else return seg;
  return seg.slice(i).trim();
}
export function analyze(path, isDir, root) {
  let rel = path;
  if (root && rel.toLowerCase().startsWith(root.toLowerCase())) rel = rel.slice(root.length);
  const segs = rel.split(/[\\/]/).filter(Boolean);
  const lastDir = isDir ? segs.length : segs.length - 1;
  const out = { year: null, category: null, org: null, project: null };
  let yearIdx = -1;
  for (let i = 0; i < Math.min(lastDir, 3); i++) {
    const y = findYear(segs[i]);
    if (y) { out.year = Number(y); yearIdx = i; break; }
  }
  let i0 = yearIdx + 1;
  if (i0 < lastDir && isLetterCat(segs[i0])) { out.category = stripPrefix(segs[i0]); i0++; }
  let proj = -1;
  for (let i = i0; i < lastDir; i++) if (isNumbered(segs[i])) { proj = i; break; }
  const orgEnd = proj >= 0 ? proj : lastDir;
  if (orgEnd > i0) out.org = segs.slice(i0, orgEnd).join(" › ");
  if (proj >= 0) out.project = stripPrefix(segs[proj]);
  return out;
}

// ---------- 접속 정보 ----------
function workerUrl() {
  process.loadEnvFile(join(repo, "web", ".env.local"));
  process.loadEnvFile(join(repo, "db", ".env.supabase"));
  const u = new URL(process.env.DATABASE_URL_SUPABASE);
  u.username = "vos_worker." + decodeURIComponent(u.username).split(".")[1];
  u.password = process.env.SUPABASE_WORKER_PASSWORD;
  return u.toString();
}

const ticksToDate = (t) => (t > 0n ? new Date(Number((t - 621355968000000000n) / 10000n)) : null);

async function main() {
  if (!existsSync(INDEX)) throw new Error(`목록 파일이 없습니다: ${INDEX}\n서버 자료 검색기에서 [목록 새로고침]을 먼저 하세요.`);
  const rl = createInterface({ input: createReadStream(INDEX, "utf8"), crlfDelay: Infinity });
  let root = "";
  let builtAt = null;
  const rows = [];
  const skipped = { personal: 0, sensitive: 0, bad: 0 };
  for await (const line of rl) {
    const p = line.split("\t");
    if (p[0] === "#ROOT") { root = p[1]; builtAt = ticksToDate(BigInt(p[2] ?? "0")); continue; }
    if (p.length < 4) { skipped.bad++; continue; }
    const isDir = p[0] === "D";
    const full = p[1];
    const path = full.replace(/^[A-Za-z]:/, "");
    if (SKIP_DIR.test(path)) { skipped.personal++; continue; }
    const name = full.replace(/\\+$/, "").split("\\").pop();
    if (SENSITIVE.test(path)) { skipped.sensitive++; continue; }
    const a = analyze(full, isDir, root);
    const dot = name.lastIndexOf(".");
    rows.push({
      path, isDir, name,
      ext: !isDir && dot > 0 ? name.slice(dot + 1).toLowerCase().slice(0, 20) : null,
      size: isDir ? null : String(p[2] || "0"),
      modified: ticksToDate(BigInt(p[3] || "0")),
      ...a,
    });
  }
  console.log(`목록: ${root} (${builtAt?.toISOString().slice(0, 16).replace("T", " ")} 기준)`);
  console.log(`올릴 항목 ${rows.length.toLocaleString()}개 · 제외: 개인폴더 ${skipped.personal.toLocaleString()} / 민감한 이름 ${skipped.sensitive.toLocaleString()} / 형식 오류 ${skipped.bad}`);
  if (DRY) {
    for (const r of rows.filter((r) => r.project).slice(0, 3)) console.log("  예:", r.year, r.category, "|", r.org, "|", r.project, "|", r.name);
    return;
  }

  const c = new Client({ connectionString: workerUrl(), ssl: { rejectUnauthorized: false } });
  await c.connect();
  const runAt = new Date();
  try {
    for (let i = 0; i < rows.length; i += BATCH) {
      const b = rows.slice(i, i + BATCH);
      await c.query(
        `INSERT INTO file_entry (path, is_dir, name, ext, size_bytes, modified_at, year, category, org_path, project_name, seen_at, gone_at)
         SELECT * , $11::timestamptz, NULL::timestamptz FROM unnest($1::text[], $2::bool[], $3::text[], $4::text[], $5::bigint[], $6::timestamptz[], $7::smallint[], $8::text[], $9::text[], $10::text[])
         ON CONFLICT (path) DO UPDATE SET is_dir = EXCLUDED.is_dir, name = EXCLUDED.name, ext = EXCLUDED.ext, size_bytes = EXCLUDED.size_bytes,
           modified_at = EXCLUDED.modified_at, year = EXCLUDED.year, category = EXCLUDED.category, org_path = EXCLUDED.org_path,
           project_name = EXCLUDED.project_name, seen_at = EXCLUDED.seen_at, gone_at = NULL`,
        [
          b.map((r) => r.path), b.map((r) => r.isDir), b.map((r) => r.name), b.map((r) => r.ext), b.map((r) => r.size),
          b.map((r) => r.modified), b.map((r) => r.year), b.map((r) => r.category), b.map((r) => r.org), b.map((r) => r.project), runAt,
        ],
      );
      process.stdout.write(`\r올리는 중 ${Math.min(i + BATCH, rows.length).toLocaleString()} / ${rows.length.toLocaleString()}`);
    }
    // 같은 최상위 폴더(예: \02.영업본부) 안에서 이번 목록에 없던 항목 = 사라짐
    const top = root.replace(/^[A-Za-z]:/, "").replace(/\\+$/, "") + "\\";
    const gone = await c.query(
      "UPDATE file_entry SET gone_at = now() WHERE gone_at IS NULL AND seen_at < $1 AND starts_with(path, $2)",
      [runAt, top],
    );
    console.log(`\n완료. 사라진 항목 표시 ${gone.rowCount}개`);
  } finally {
    await c.end();
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((e) => {
    console.error("\n실패:", e.message);
    process.exit(1);
  });
}
