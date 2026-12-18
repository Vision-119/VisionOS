import "server-only";
import { pool, type Db } from "../pg";
import { asDbError } from "./projects";

// 서버 검색: file_entry (회사 서버 폴더·파일 목록, tools/server-search/upload-index.mjs 가 올림) 를 찾는다.
// 서버 자료 검색기(ServerSearch.ps1)의 Search() 와 같은 규칙:
//  - 띄어쓰기·쉼표로 나눈 단어가 모두 들어간 항목 (대소문자 무시)
//  - 기본은 이름에서, 「상위 경로 포함」이면 전체 경로에서
//  - 폴더 먼저, 그다음 경로 순
// 사라진 항목(gone_at)과 민감 표시(sensitivity) 항목은 내보내지 않는다.

export type FileMode = "all" | "dirs" | "files";

export type FileSearch = {
  q: string;
  year?: number | null;
  mode?: FileMode;
  inPath?: boolean;
  limit?: number;
};

export type FileHit = {
  path: string;
  isDir: boolean;
  name: string;
  ext: string | null;
  size: number | null;
  modified: string | null;
  year: number | null;
  category: string | null;
  org: string | null;
  project: string | null;
};

/** total 은 COUNT_CAP 까지만 센다 (넘으면 capped). 전체를 세면 2글자 검색이 수 초 걸린다. */
export type FileSearchResult = { total: number; capped: boolean; rows: FileHit[] };

export const MAX_FILE_RESULTS = 200;
export const COUNT_CAP = 5000;
const MAX_KEYS = 8;

/** ILIKE 패턴용: %, _, \ 를 글자 그대로 */
const likeEscape = (s: string) => s.replace(/[\\%_]/g, (c) => "\\" + c);

export const searchKeys = (q: string) =>
  q
    .normalize("NFC")
    .split(/[\s,]+/)
    .map((k) => k.trim())
    .filter(Boolean)
    .slice(0, MAX_KEYS);

/** SQL 과 값 (DB 없이 시험할 수 있게 따로 만든다) */
export function buildFileSearch(
  s: FileSearch,
): { sql: string; countSql: string; params: unknown[]; countParams: unknown[] } | null {
  const keys = searchKeys(s.q);
  if (!keys.length) return null;
  const params: unknown[] = [];
  const where = ["gone_at IS NULL", "sensitivity = 'normal'"];
  const col = s.inPath ? "path" : "name";
  for (const k of keys) {
    params.push(`%${likeEscape(k)}%`);
    where.push(`${col} ILIKE $${params.length}`);
  }
  if (s.year) {
    params.push(s.year);
    where.push(`year = $${params.length}`);
  }
  if (s.mode === "dirs") where.push("is_dir");
  if (s.mode === "files") where.push("NOT is_dir");
  const filter = where.join(" AND ");
  const countParams = [...params, COUNT_CAP + 1];
  params.push(Math.min(Math.max(s.limit ?? MAX_FILE_RESULTS, 1), MAX_FILE_RESULTS));
  const sql = `SELECT path, is_dir, name, ext, size_bytes, modified_at, year, category, org_path, project_name
  FROM file_entry
 WHERE ${filter}
 ORDER BY is_dir DESC, path
 LIMIT $${params.length}`;
  const countSql = `SELECT count(*)::int AS n FROM (SELECT 1 FROM file_entry WHERE ${filter} LIMIT $${countParams.length}) x`;
  return { sql, countSql, params, countParams };
}

export async function searchFiles(s: FileSearch, db: Db = pool): Promise<FileSearchResult> {
  const built = buildFileSearch(s);
  if (!built) return { total: 0, capped: false, rows: [] };
  let rows: Record<string, unknown>[];
  let n: number;
  try {
    const [r, c] = await Promise.all([db.query(built.sql, built.params), db.query(built.countSql, built.countParams)]);
    rows = r.rows;
    n = Number(c.rows[0]?.n ?? 0);
  } catch (e) {
    throw asDbError(e);
  }
  return {
    total: Math.min(n, COUNT_CAP),
    capped: n > COUNT_CAP,
    rows: rows.map((r) => ({
      path: String(r.path),
      isDir: Boolean(r.is_dir),
      name: String(r.name),
      ext: (r.ext as string | null) ?? null,
      size: r.size_bytes == null ? null : Number(r.size_bytes),
      modified: r.modified_at ? new Date(r.modified_at as string).toISOString() : null,
      year: (r.year as number | null) ?? null,
      category: (r.category as string | null) ?? null,
      org: (r.org_path as string | null) ?? null,
      project: (r.project_name as string | null) ?? null,
    })),
  };
}

/** 연도 고르기 목록 (최신 먼저) 과 목록 기준 시각 */
export async function fileIndexInfo(db: Db = pool): Promise<{ years: number[]; seenAt: string | null; count: number }> {
  try {
    const [y, s] = await Promise.all([
      db.query("SELECT DISTINCT year FROM file_entry WHERE gone_at IS NULL AND year IS NOT NULL ORDER BY year DESC"),
      db.query("SELECT max(seen_at) AS seen_at, count(*)::int AS n FROM file_entry WHERE gone_at IS NULL"),
    ]);
    return {
      years: y.rows.map((r) => Number(r.year)),
      seenAt: s.rows[0]?.seen_at ? new Date(s.rows[0].seen_at).toISOString() : null,
      count: Number(s.rows[0]?.n ?? 0),
    };
  } catch (e) {
    throw asDbError(e);
  }
}
