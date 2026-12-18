import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("../pg", () => ({ pool: { query: vi.fn() } }));

const { buildFileSearch, searchKeys, searchFiles } = await import("./files");

describe("서버 검색 쿼리", () => {
  it("빈 검색어는 쿼리를 만들지 않는다", () => {
    expect(buildFileSearch({ q: "  , " })).toBeNull();
  });

  it("단어마다 이름 ILIKE, 사라진·민감 항목 제외, 폴더 먼저", () => {
    const b = buildFileSearch({ q: "평택시청  안성천" })!;
    expect(b.params).toEqual(["%평택시청%", "%안성천%", 200]);
    expect(b.countParams).toEqual(["%평택시청%", "%안성천%", 5001]);
    expect(b.countSql).toContain("LIMIT $3) x");
    expect(b.sql).toContain("name ILIKE $1 AND name ILIKE $2");
    expect(b.sql).toContain("gone_at IS NULL AND sensitivity = 'normal'");
    expect(b.sql).toContain("ORDER BY is_dir DESC, path");
  });

  it("상위 경로 포함 · 연도 · 폴더만", () => {
    const b = buildFileSearch({ q: "착수계", inPath: true, year: 2026, mode: "dirs", limit: 50 })!;
    expect(b.sql).toContain("path ILIKE $1");
    expect(b.sql).toContain("year = $2");
    expect(b.sql).toContain("AND is_dir");
    expect(b.params).toEqual(["%착수계%", 2026, 50]);
  });

  it("%, _, \\ 는 글자 그대로 찾는다 (와일드카드 아님)", () => {
    expect(buildFileSearch({ q: "100%_a\\b" })!.params[0]).toBe("%100\\%\\_a\\\\b%");
  });

  it("단어는 8개까지, 결과는 200개까지", () => {
    expect(searchKeys("a b c d e f g h i j")).toHaveLength(8);
    expect(buildFileSearch({ q: "a", limit: 9999 })!.params.at(-1)).toBe(200);
  });

  it("행을 화면용으로 바꾸고 건수는 5,000 까지만 센다", async () => {
    const row = { path: "\\02.영업본부\\a", is_dir: true, name: "a", ext: null, size_bytes: null, modified_at: "2026-12-01T00:00:00Z", year: 2026, category: "공사", org_path: "평택시청", project_name: "사업" };
    const fake = (n: number) => ({ query: vi.fn((sql: string) => Promise.resolve({ rows: sql.includes("count(*)") ? [{ n }] : [row] })) });
    expect(await searchFiles({ q: "a" }, fake(5001) as never)).toMatchObject({ total: 5000, capped: true });
    const r = await searchFiles({ q: "a" }, fake(1234) as never);
    expect(r).toMatchObject({ total: 1234, capped: false });
    expect(r.rows[0]).toMatchObject({ isDir: true, org: "평택시청", project: "사업", size: null, year: 2026 });
  });
});
