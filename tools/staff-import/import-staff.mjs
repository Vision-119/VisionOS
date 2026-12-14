// 직원 명부 넣기: git 밖 CSV → VISION OS DB (app_user · user_membership).
//
//   node tools/staff-import/import-staff.mjs <파일.csv>           미리보기 (DB 에 쓰지 않음, 건수만)
//   node tools/staff-import/import-staff.mjs <파일.csv> --apply   실제로 넣기
//
// CSV 머리줄: email,name,position,ext,team,level,aliases,system
//   position = 직급 (주임 · 과장 · 전무 …), team = 포털 팀 id (department.app_key),
//   level = 권한 등급: 수퍼관리자 · 관리자 · 팀장 · 멤버 (또는 super_admin · admin · leader · member, 비우면 멤버),
//   system = "1" 이면 기술용 계정, aliases = 같은 사람으로 로그인되는 다른 주소 (공백으로 구분, 대부분 비움).
//   예전 CSV(title · leader · admin 칸)도 읽는다: level 칸이 없으면 admin=1 → 관리자, leader=1 → 팀장. title 은 무시한다 (V10 에서 삭제).
// - 수퍼관리자는 CSV 로 만들거나 내리지 않는다: 이미 수퍼관리자인 사람의 등급은 그대로 두고, 새 수퍼관리자는 사용자 관리 화면에서 정한다.
//   단 DB 에 수퍼관리자가 한 명도 없을 때(처음 넣을 때)만 CSV 의 수퍼관리자를 받아들인다.
// - 이메일로 찾아서 있으면 고치고 없으면 더한다. 다시 돌려도 안전하다.
// - 비밀번호는 건드리지 않는다 (새 사람은 임시 비밀번호로 첫 로그인 → 새 비밀번호).
// - CSV 에 없는 사람은 지우지 않는다 (퇴사는 사용자 관리 화면에서 「퇴사」로).
// - 접속: web/.env.local 의 DATABASE_URL (앱 계정 vos_app). 개인정보는 화면에 찍지 않는다.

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
  console.error("CSV 파일 경로를 주세요: node tools/staff-import/import-staff.mjs <파일.csv> [--apply]");
  process.exit(1);
}

/** Small RFC 4180 parser (quoted fields, doubled quotes, CRLF). */
function parseCsv(text) {
  const rows = [];
  let row = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n") { row.push(cell.replace(/\r$/, "")); rows.push(row); row = []; cell = ""; }
    else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim()));
}

const [head, ...body] = parseCsv(readFileSync(file, "utf8").replace(/^﻿/, ""));
const NEED = ["email", "name", "position", "ext", "team", "aliases", "system"];
const LEVEL_WORDS = { 수퍼관리자: "super_admin", 관리자: "admin", 팀장: "leader", 멤버: "member", 팀원: "member",
  super_admin: "super_admin", admin: "admin", leader: "leader", member: "member", "": "member" };
const missing = NEED.filter((h) => !head.includes(h));
if (!head.includes("level") && !(head.includes("leader") && head.includes("admin"))) missing.push("level");
if (missing.length) {
  console.error(`머리줄에 없는 칸: ${missing.join(", ")}`);
  process.exit(1);
}
const col = (r, h) => (r[head.indexOf(h)] ?? "").trim();
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const problems = [];
const people = body.map((r, i) => {
  const p = {
    line: i + 2,
    email: col(r, "email").toLowerCase(),
    name: col(r, "name"),
    position: col(r, "position") || null,
    ext: col(r, "ext") || null,
    team: col(r, "team") || null,
    level: head.includes("level")
      ? LEVEL_WORDS[col(r, "level").toLowerCase()] ?? LEVEL_WORDS[col(r, "level")] ?? null
      : col(r, "admin") === "1" ? "admin" : col(r, "leader") === "1" ? "leader" : "member",
    aliases: col(r, "aliases").toLowerCase().split(/\s+/).filter(Boolean),
    system: col(r, "system") === "1",
  };
  if (!EMAIL.test(p.email)) problems.push(`${p.line}줄: 이메일 형식`);
  if (!p.name) problems.push(`${p.line}줄: 이름 없음`);
  if (!p.level) problems.push(`${p.line}줄: 권한 등급을 모름 (수퍼관리자 · 관리자 · 팀장 · 멤버)`);
  const adminLevel = p.level === "admin" || p.level === "super_admin";
  if (!p.team && !adminLevel) problems.push(`${p.line}줄: 관리자가 아닌데 소속 없음 (소속 없이 넣음)`);
  return p;
});
const dupes = people.filter((p, i) => people.findIndex((x) => x.email === p.email) !== i);
if (dupes.length) problems.push(`같은 이메일 두 번: ${dupes.map((d) => d.line + "줄").join(", ")}`);

const env = readFileSync(join(repo, "web", ".env.local"), "utf8");
const url = (env.match(/^DATABASE_URL=(.*)$/m) || [])[1]?.trim().replace(/^["']|["']$/g, "");
if (!url) {
  console.error("web/.env.local 에 DATABASE_URL 이 없습니다.");
  process.exit(1);
}
const local = /@(localhost|127\.0\.0\.1|db)[:/]/.test(url);
const db = new Client({ connectionString: url, ssl: local ? undefined : { rejectUnauthorized: false } });
await db.connect();

try {
  const teams = new Map((await db.query("SELECT app_key, id FROM department WHERE app_key IS NOT NULL")).rows.map((r) => [r.app_key, r.id]));
  if (!teams.size) throw new Error("department 에 부서가 없습니다. V7 마이그레이션을 먼저 적용하세요.");
  for (const p of people) if (p.team && !teams.has(p.team)) problems.push(`${p.line}줄: 모르는 팀 "${p.team}"`);
  const existing = new Set((await db.query("SELECT email FROM app_user")).rows.map((r) => r.email));
  const adds = people.filter((p) => !existing.has(p.email)).length;

  const by = (k) => Object.entries(people.reduce((m, p) => ((m[p[k] ?? "(없음)"] = (m[p[k] ?? "(없음)"] || 0) + 1), m), {}));
  const count = (l) => people.filter((p) => p.level === l).length;
  console.log(`읽은 사람 ${people.length}명 — 새로 ${adds}, 고침 ${people.length - adds} · 수퍼관리자 ${count("super_admin")} · 관리자 ${count("admin")} · 팀장 ${count("leader")} · 멤버 ${count("member")}`);
  console.log("팀별:", by("team").map(([k, n]) => `${k} ${n}`).join(", "));
  if (problems.length) console.log("확인할 줄:\n  " + problems.join("\n  "));
  if (problems.some((x) => /이메일 형식|이름 없음|모르는 팀|두 번|권한 등급/.test(x))) throw new Error("위 문제를 고친 뒤 다시 돌리세요.");
  // 수퍼관리자는 처음 넣을 때만 CSV 로 정한다. 그 뒤로는 사용자 관리 화면에서 (실수로 CSV 가 권한을 올리거나 내리지 않게).
  const supers = new Set((await db.query("SELECT email FROM app_user WHERE access_level = 'super_admin' AND status = 'active'")).rows.map((r) => r.email));
  const firstTime = supers.size === 0;
  if (!firstTime && count("super_admin")) console.log("수퍼관리자가 이미 있어 CSV 의 수퍼관리자 표시는 관리자로 넣습니다 (사용자 관리 화면에서 바꾸세요).");
  if (firstTime && !count("super_admin")) throw new Error("수퍼관리자가 아무도 없습니다. CSV 에서 한 명 이상을 level=수퍼관리자 로 정하세요.");
  if (!APPLY) {
    console.log("미리보기만 했습니다. 넣으려면 끝에 --apply 를 붙이세요.");
  } else {
    await db.query("BEGIN");
    for (const p of people) {
      const level = supers.has(p.email) ? "super_admin" : p.level === "super_admin" && !firstTime ? "admin" : p.level;
      const { rows } = await db.query(
        `INSERT INTO app_user (email, name, position, ext, login_aliases, is_system, access_level, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'active')
         ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name, position = EXCLUDED.position, ext = EXCLUDED.ext,
           login_aliases = EXCLUDED.login_aliases, is_system = EXCLUDED.is_system, access_level = EXCLUDED.access_level, updated_at = now()
         RETURNING id`,
        [p.email, p.name, p.position, p.ext, p.aliases, p.system, level],
      );
      const id = rows[0].id;
      await db.query("DELETE FROM user_membership WHERE user_id = $1 AND is_primary", [id]);
      if (p.team) {
        await db.query(
          `INSERT INTO user_membership (user_id, department_id, is_primary) VALUES ($1, $2, true)
           ON CONFLICT (user_id, department_id) DO UPDATE SET is_primary = true`,
          [id, teams.get(p.team)],
        );
      }
    }
    await db.query("INSERT INTO audit_log (action, target_table, detail) VALUES ('import', 'app_user', $1)", [
      JSON.stringify({ source: "staff-import", count: people.length, added: adds }),
    ]);
    await db.query("COMMIT");
    const n = (await db.query("SELECT count(*)::int AS n FROM app_user WHERE status = 'active'")).rows[0].n;
    console.log(`넣었습니다. 지금 재직 중인 사람 ${n}명.`);
  }
} catch (e) {
  await db.query("ROLLBACK").catch(() => undefined);
  console.error(e.message);
  process.exitCode = 1;
} finally {
  await db.end();
}
