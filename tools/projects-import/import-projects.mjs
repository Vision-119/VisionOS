// 현황판 동기화 프로그램이 만든 zdata.js(Z: 사업 폴더 목록)를 VISION OS 폴더 동기화 입구로 보낸다.
//
//   node tools/projects-import/import-projects.mjs                      # 미리 보기만 (보내지 않음)
//   node tools/projects-import/import-projects.mjs --send               # http://localhost:3000 으로 보냄
//   node tools/projects-import/import-projects.mjs --send --url https://os-vision119.vercel.app
//   --year 2026        그 연도 폴더만 (처음 넣을 때 빠름: 한 번에 수천 건은 몇 분 걸림)
//
// 파일: tools/projects-import/data/zdata.js (git 밖). 원본은 Z:\04.기업부설연구소\Visionable\08. AI 자동화\02.영업본부\현황판\zdata.js
//       — Z 드라이브는 읽기만 하고, 복사본을 여기에 둔다.
// 토큰: web/.env.local 의 SYNC_TOKEN 을 읽는다 (화면에 찍지 않음).
// 주의: 보내는 곳의 서버가 쓰는 DB(DATABASE_URL)에 들어간다. dev 서버가 Supabase 를 쓰면 Supabase 에 들어간다.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const send = args.includes("--send");
const url = (args[args.indexOf("--url") + 1] && args.includes("--url") ? args[args.indexOf("--url") + 1] : "http://localhost:3000").replace(/\/$/, "");
const onlyYear = args.includes("--year") ? args[args.indexOf("--year") + 1] : "";
const file = args.includes("--file") ? args[args.indexOf("--file") + 1] : join(here, "data", "zdata.js");

// zdata.js 는 `window.ZDATA={...}` 한 줄. 코드로 실행하지 않고 JSON 부분만 읽는다.
const raw = readFileSync(file, "utf8").trim();
const m = raw.match(/^window\.ZDATA\s*=\s*([\s\S]*?);?\s*$/);
if (!m) throw new Error("zdata.js 가 window.ZDATA={...} 모양이 아닙니다.");
const z = JSON.parse(m[1]);
if (!z?.ok || !Array.isArray(z.items)) throw new Error("zdata.js 모양이 다릅니다 (window.ZDATA.items 없음).");

const TYPES = new Set(["nap", "proc", "cons", "svc", "gen"]);
const items = z.items
  .filter((i) => TYPES.has(i.type) && i.path && i.name)
  .filter((i) => !onlyYear || i.path.includes(`${onlyYear}년`))
  .map((i) => ({
    path: i.path,
    name: i.name,
    num: i.num ?? "",
    type: i.type,
    client: i.client ?? "",
    ...(i.dept ? { dept: i.dept } : {}),
    ...(i.suffix ? { suffix: i.suffix } : {}),
    ...(Array.isArray(i.subs) ? { subs: i.subs } : {}),
  }));

const count = (f) => items.reduce((a, i) => ((a[f(i)] = (a[f(i)] ?? 0) + 1), a), {});
console.log(`zdata: ${z.at} 기준, 사업 폴더 ${items.length}건 (건너뜀 ${z.items.length - items.length})`);
console.log("연도별", count((i) => i.path.match(/(\d{4})년/)?.[1] ?? "?"));
console.log("유형별", count((i) => i.type));
console.log("담당자 폴더 있음", items.filter((i) => (i.subs ?? []).some((s) => /^\d+\.\s*담당자_/.test(s.normalize("NFC")))).length);

if (!send) {
  console.log("\n미리 보기만 했습니다. 보내려면 --send (기본 주소 http://localhost:3000, 다른 곳은 --url).");
  process.exit(0);
}

const env = readFileSync(join(here, "..", "..", "web", ".env.local"), "utf8");
const token = env.match(/^SYNC_TOKEN=["']?([^"'\r\n]+)/m)?.[1];
if (!token) throw new Error("web/.env.local 에 SYNC_TOKEN 이 없습니다.");

const body = JSON.stringify({ ok: true, at: z.at, count: items.length, items });
console.log(`\n${url}/api/sync/folders 로 보냅니다 (${(body.length / 1024 / 1024).toFixed(1)} MB)…`);
const res = await fetch(`${url}/api/sync/folders`, {
  method: "POST",
  headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
  body,
});
console.log(res.status, await res.text());
if (!res.ok) process.exit(1);
