// 사업번호(project.project_no) 채우기 — VISION 사업관리 표(TSV: 사업번호·발주처·사업명·유형)를 DB 사업과 맞춰 본다.
// 기본은 미리 보기(dry-run). --write 를 주면 맞은 것만 project_no 에 넣는다(이미 번호가 있는 사업은 건드리지 않음).
//   node tools/projects-import/match-project-no.mjs [--file data/project-no-2026.tsv] [--year 2026] [--write]
// DB 주소는 web/.env.local 의 DATABASE_URL 을 스크립트 안에서만 읽는다(출력하지 않음).
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const webDir = path.resolve(here, "../../web");
const pg = createRequire(path.join(webDir, "package.json"))("pg");

const args = process.argv.slice(2);
const opt = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d);
const file = path.resolve(here, opt("--file", "data/project-no-2026.tsv"));
const year = Number(opt("--year", "2026"));
const write = args.includes("--write");
// 사람이 정한 짝(같은 이름 사업이 여럿일 때): 사업번호 → 폴더 경로 끝. "*" 는 1순위 후보를 그대로 받아들인다는 뜻.
const pinFile = path.resolve(here, opt("--pins", "data/project-no-pins.tsv"));
const pins = new Map(fs.existsSync(pinFile) ? fs.readFileSync(pinFile, "utf8").split(/\r?\n/).slice(1).filter(Boolean).map((l) => l.split("\t").map((s) => s.trim())) : []);

// 유형 → DB biz_type (공사는 공사·일반공사 둘 다 construction)
const BIZ = { 물품: "procure_delivery", 공사: "construction", 용역: "service", 납품: "delivery" };
const NO = /^V[MGYN]\d{2}-\d{3}-[A-Z]{2}$/;

const norm = (s) => (s ?? "").normalize("NFC").toLowerCase().replace(/\(완료\)|\(취소\)/g, "").replace(/[\s\-_·,.'"()[\]{}~]/g, "");
const bigrams = (s) => { const m = new Map(); for (let i = 0; i < s.length - 1; i++) { const b = s.slice(i, i + 2); m.set(b, (m.get(b) ?? 0) + 1); } return m; };
function dice(a, b) {
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return 0;
  const x = bigrams(a), y = bigrams(b);
  let hit = 0;
  for (const [k, n] of x) hit += Math.min(n, y.get(k) ?? 0);
  return (2 * hit) / (a.length - 1 + b.length - 1);
}

const rows = fs.readFileSync(file, "utf8").split(/\r?\n/).slice(1).filter(Boolean).map((l) => {
  const [no, client, name, type] = l.split("\t").map((s) => s.trim());
  return { no, client, name, type };
});
const bad = rows.filter((r) => !NO.test(r.no) || !BIZ[r.type]);
if (bad.length) { console.error("형식이 맞지 않는 줄:", bad); process.exit(1); }
const dup = rows.map((r) => r.no).filter((n, i, a) => a.indexOf(n) !== i);
if (dup.length) { console.error("겹치는 사업번호:", dup); process.exit(1); }

const env = fs.readFileSync(path.join(webDir, ".env.local"), "utf8");
const url = env.match(/^DATABASE_URL=(.*)$/m)?.[1].trim().replace(/^"|"$/g, "");
if (!url) { console.error("web/.env.local 에 DATABASE_URL 이 없습니다."); process.exit(1); }
const db = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } });
await db.connect();

const { rows: projects } = await db.query(
  `SELECT p.id, p.project_no, p.name, p.biz_type, p.nas_path, o.name AS client
     FROM project p LEFT JOIN organization o ON o.id = p.client_org_id
    WHERE p.year = $1`,
  [year],
);
const taken = new Set((await db.query(`SELECT project_no FROM project WHERE project_no IS NOT NULL`)).rows.map((r) => r.project_no));

// 점수: 같은 발주처면 사업명끼리, 발주처가 다르면 발주처+사업명 전체(또는 사업명 - 0.15). 유형이 다르면 후보에서 뺀다.
// DB 이름 뒤에 메모가 붙은 경우(_무료, -담당과 이름, _정산X …): DB 사업명이 표 사업명으로 시작하면 0.95.
function score(r, p) {
  const sameClient = norm(p.client) === norm(r.client);
  const a = norm(r.name), b = norm(p.name);
  if (sameClient && a === b) return 1;
  if (sameClient && a.length >= 6 && b.startsWith(a)) return 0.95;
  const s = sameClient ? dice(a, b) : Math.max(dice(norm(r.client + r.name), norm((p.client ?? "") + p.name)), dice(a, b) - 0.15);
  return Math.min(s, 0.99);
}
const scored = rows.map((r) => {
  const cands = projects.filter((p) => p.biz_type === BIZ[r.type]).map((p) => ({ p, s: score(r, p) })).sort((a, b) => b.s - a.s);
  return { r, best: cands[0], next: cands[1] };
});

// 한 사업에 두 번호가 붙지 않게: 점수 높은 순으로 배정.
const used = new Set();
const ok = [], weak = [], none = [];
for (const x of [...scored].sort((a, b) => (b.best?.s ?? 0) - (a.best?.s ?? 0))) {
  const { r, best, next } = x;
  const pin = pins.get(r.no);
  if (pin && pin !== "*") {
    const hit = projects.filter((p) => (p.nas_path ?? "").endsWith(pin));
    if (hit.length === 1 && !used.has(hit[0].id)) { used.add(hit[0].id); ok.push({ no: r.no, id: hit[0].id, had: hit[0].project_no, score: "pin", sheet: `${r.client}_${r.name}`, db: `${hit[0].client}_${hit[0].name}` }); }
    else none.push({ no: r.no, client: r.client, name: r.name, best: `지정한 폴더를 찾지 못함 (${hit.length}건)` });
    continue;
  }
  if (pin === "*" && best && !used.has(best.p.id)) { used.add(best.p.id); ok.push({ no: r.no, id: best.p.id, had: best.p.project_no, score: "pin", sheet: `${r.client}_${r.name}`, db: `${best.p.client}_${best.p.name}` }); continue; }
  if (!best || best.s < 0.6) { none.push({ no: r.no, client: r.client, name: r.name, best: best ? `${best.p.client}_${best.p.name} (${best.s.toFixed(2)})` : "-" }); continue; }
  const clear = best.s === 1 ? !next || next.s < 1 : best.s >= 0.85 && (!next || best.s - next.s >= 0.05);
  if (!clear || used.has(best.p.id)) { weak.push({ no: r.no, sheet: `${r.client}_${r.name}`, db: `${best.p.client}_${best.p.name}`, score: best.s.toFixed(2), next: next ? `${next.s.toFixed(2)} ${next.p.client}_${next.p.name}` : "-" }); continue; }
  used.add(best.p.id);
  ok.push({ no: r.no, id: best.p.id, had: best.p.project_no, score: best.s.toFixed(2), sheet: `${r.client}_${r.name}`, db: `${best.p.client}_${best.p.name}` });
}

console.log(`표 ${rows.length}줄 · DB ${year}년 사업 ${projects.length}건`);
console.log(`확실히 맞음 ${ok.length} · 확인 필요 ${weak.length} · 못 찾음 ${none.length}`);
const notExact = ok.filter((m) => m.score !== "1.00");
if (notExact.length) { console.log("\n[맞음 — 이름이 조금 다른 것]"); console.table(notExact.map(({ id, had, ...m }) => m)); }
if (weak.length) { console.log("\n[확인 필요 — 넣지 않음]"); console.table(weak); }
if (none.length) { console.log("\n[못 찾음 — 넣지 않음]"); console.table(none); }

if (write) {
  const todo = ok.filter((m) => !m.had && !taken.has(m.no));
  await db.query("BEGIN");
  try {
    for (const m of todo) {
      const res = await db.query(`UPDATE project SET project_no = $1, updated_at = now() WHERE id = $2 AND project_no IS NULL`, [m.no, m.id]);
      if (res.rowCount)
        await db.query(`INSERT INTO audit_log (user_id, action, target_table, target_id, detail) VALUES (NULL, 'update', 'project', $1, $2)`, [
          m.id,
          JSON.stringify({ field: "project_no", to: m.no, source: "tools/projects-import/match-project-no", match: m.score }),
        ]);
    }
    await db.query("COMMIT");
    console.log(`\n넣음 ${todo.length}건 (이미 번호가 있거나 번호가 쓰인 ${ok.length - todo.length}건은 건너뜀)`);
  } catch (e) {
    await db.query("ROLLBACK");
    throw e;
  }
} else {
  console.log("\n미리 보기입니다. 넣으려면 --write");
}
await db.end();
