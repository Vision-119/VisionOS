// 영업보고 기록 옮기기: 「VS영업기획 현황판」 artifact 의 [엑셀] 파일 → VISION OS DB(sales_visit).
//
//   node tools/visits-import/import-visits.mjs <엑셀 파일>           미리보기 (DB 에 쓰지 않음, 건수만)
//   node tools/visits-import/import-visits.mjs <엑셀 파일> --apply   실제로 넣기
//
// - 엑셀은 artifact 영업보고 화면 위쪽 [엑셀] 버튼으로 받은 지자체_영업방문관리_YYYYMMDD.xlsx (방문이력 + 방문계획 시트).
// - 접속: web/.env.local 의 DATABASE_URL (앱 계정 vos_app).
// - 담당자 이름·연락처·메일은 개인정보라 화면에 찍지 않는다. 건수와 문제 줄 번호만 보여 준다.
// - 다시 돌려도 같은 기록(기관·방문일·상태·부서·면담 내용이 같은 줄)은 건너뛴다.
// - 원래 작성자 이름은 비고 끝에 「원래 작성: 이름」으로 남긴다 (사람 계정과 짝지을 수 없어서).

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, "..", "..");
const require = createRequire(join(repo, "web", "package.json"));
const { Client } = require("pg");

const file = process.argv[2];
const APPLY = process.argv.includes("--apply");
if (!file || !existsSync(file)) {
  console.error("엑셀 파일 경로를 주세요: node tools/visits-import/import-visits.mjs <파일.xlsx> [--apply]");
  process.exit(1);
}

const REGIONS = new Set("서울 부산 대구 인천 광주 대전 울산 세종 경기 강원 충북 충남 전북 전남 경북 경남 제주 전국".split(" "));
const STATUSES = new Set(["완료", "못만남", "계획", "확정"]);
const REACTS = new Set(["○", "△", "×", "-"]);
const DATE = /^\d{4}-\d{2}-\d{2}$/;

// .jsonl = artifact DB 에서 바로 받은 기록 (한 줄에 하나, 필드 이름은 artifact 그대로). 그 밖에는 엑셀.
const out = /\.jsonl$/i.test(file)
  ? readFileSync(file, "utf8")
  : execFileSync("python", ["-I", join(here, "read_xlsx.py"), file], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
const rows = out.split(/\r?\n/).filter(Boolean).map((l) => JSON.parse(l));

const problems = [];
const recs = rows.map((r, i) => {
  const note = [r.note];
  let date = r.date || null;
  if (date && !DATE.test(date)) {
    note.push(`방문일(원문): ${date}`);
    date = null;
  }
  let region = r.region || null;
  if (region && !REGIONS.has(region)) {
    problems.push(`${i + 1}번째 줄: 광역 값을 알 수 없어 비웠습니다`);
    note.push(`광역(원문): ${region}`);
    region = null;
  }
  let status = r.status || (r.sheet === "방문계획" ? "계획" : "완료");
  if (!STATUSES.has(status)) {
    problems.push(`${i + 1}번째 줄: 상태 값을 알 수 없어 '완료'로 넣습니다`);
    status = "완료";
  }
  const react = REACTS.has(r.react) ? r.react : null;
  if (r.writer) note.push(`원래 작성: ${r.writer}`);
  const nn = (s) => (s ? s : null);
  return [region, r.org, nn(r.dept), date, status, react, nn(r.pos), nn(r.name), nn(r.tel), nn(r.email), nn(r.memo), nn(r.next), nn(note.filter(Boolean).join("\n"))];
});

const by = {};
recs.forEach((r) => (by[r[4]] = (by[r[4]] ?? 0) + 1));
console.log(`읽은 기록 ${recs.length}건 —`, Object.entries(by).map(([k, n]) => `${k} ${n}`).join(", "));
problems.forEach((p) => console.log("  ·", p));

if (!APPLY) {
  console.log("미리보기만 했습니다. 넣으려면 끝에 --apply 를 붙이세요.");
  process.exit(0);
}

process.loadEnvFile(join(repo, "web", ".env.local"));
const url = process.env.DATABASE_URL;
if (!url) throw new Error("web/.env.local 에 DATABASE_URL 이 없습니다.");
const local = /@(localhost|127\.0\.0\.1|db)[:/]/.test(url);
const c = new Client({ connectionString: url, ssl: local ? undefined : { rejectUnauthorized: false } });
await c.connect();
let added = 0;
let skipped = 0;
try {
  await c.query("BEGIN");
  for (const r of recs) {
    const dup = await c.query(
      `SELECT 1 FROM sales_visit WHERE deleted_at IS NULL AND org = $1 AND visit_date IS NOT DISTINCT FROM $2::date
         AND status = $3 AND dept IS NOT DISTINCT FROM $4 AND memo IS NOT DISTINCT FROM $5 LIMIT 1`,
      [r[1], r[3], r[4], r[2], r[10]],
    );
    if (dup.rowCount) {
      skipped++;
      continue;
    }
    await c.query(
      `INSERT INTO sales_visit (region, org, dept, visit_date, status, react, contact_pos, contact_name, contact_tel,
         contact_email, memo, next_action, note, source)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'artifact')`,
      r,
    );
    added++;
  }
  await c.query(
    "INSERT INTO audit_log (user_id, action, target_table, target_id, detail) VALUES (NULL, 'import', 'sales_visit', NULL, $1)",
    [JSON.stringify({ added, skipped, source: "artifact-xlsx" })],
  );
  await c.query("COMMIT");
} catch (e) {
  await c.query("ROLLBACK");
  throw e;
} finally {
  await c.end();
}
console.log(`넣음 ${added}건 · 이미 있어 건너뜀 ${skipped}건`);
