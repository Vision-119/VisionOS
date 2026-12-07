import { afterAll, describe, expect, it } from "vitest";
import { Pool } from "pg";
import { DB_UNAVAILABLE, applyFolderSync, listProjects } from "./projects";

// DB 가 꺼져 있으면(포트 1 = 아무도 듣지 않음) 화면이 멈추지 않도록 평범한 Error 로 바뀌어야 한다.
describe("DB unavailable", () => {
  const down = new Pool({ connectionString: "postgres://nobody:none@127.0.0.1:1/none", connectionTimeoutMillis: 2000 });
  afterAll(() => down.end());

  it("listProjects rejects with DB_UNAVAILABLE", async () => {
    await expect(listProjects(down)).rejects.toThrow(DB_UNAVAILABLE);
  });

  it("transactional writes reject with DB_UNAVAILABLE", async () => {
    const payload = { ok: true, at: new Date().toISOString(), items: [] };
    await expect(applyFolderSync(payload, down)).rejects.toThrow(DB_UNAVAILABLE);
  });
});
