import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../../lib/repo/projects", () => ({ applyFolderSync: vi.fn() }));

import { applyFolderSync } from "../../../../lib/repo/projects";
import { POST } from "./route";

const mocked = vi.mocked(applyFolderSync);
const TOKEN = "test-token-123";
const body = { ok: true, at: "2026-12-05T00:00:00Z", items: [{ path: "x", name: "x", num: "1", type: "nap", client: "c" }] };

function req(init: { auth?: string | null; body?: string; headers?: Record<string, string> } = {}) {
  const headers: Record<string, string> = { "content-type": "application/json", ...init.headers };
  if (init.auth !== null) headers.authorization = init.auth ?? `Bearer ${TOKEN}`;
  return new Request("http://localhost/api/sync/folders", { method: "POST", headers, body: init.body ?? JSON.stringify(body) });
}

describe("POST /api/sync/folders", () => {
  beforeEach(() => {
    process.env.SYNC_TOKEN = TOKEN;
    mocked.mockReset();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    delete process.env.SYNC_TOKEN;
    vi.restoreAllMocks();
  });

  it("503 when SYNC_TOKEN is missing or empty", async () => {
    delete process.env.SYNC_TOKEN;
    expect((await POST(req())).status).toBe(503);
    process.env.SYNC_TOKEN = "";
    expect((await POST(req())).status).toBe(503);
    expect(mocked).not.toHaveBeenCalled();
  });

  it("401 for wrong, shorter, or missing token", async () => {
    expect((await POST(req({ auth: "Bearer wrong-token-xyz" }))).status).toBe(401);
    expect((await POST(req({ auth: "Bearer x" }))).status).toBe(401);
    expect((await POST(req({ auth: null }))).status).toBe(401);
    expect(mocked).not.toHaveBeenCalled();
  });

  it("400 for bad JSON and non-object body", async () => {
    expect((await POST(req({ body: "{nope" }))).status).toBe(400);
    expect((await POST(req({ body: "[1]" }))).status).toBe(400);
    expect((await POST(req({ body: "null" }))).status).toBe(400);
    expect(mocked).not.toHaveBeenCalled();
  });

  it("400 for {ok:false} (repo rejects as empty payload)", async () => {
    mocked.mockRejectedValue(new Error("empty payload"));
    const res = await POST(req({ body: JSON.stringify({ ok: false, at: "2026-12-05T00:00:00Z", items: [] }) }));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "empty payload" });
  });

  it('400 for non-boolean ok ("false" string)', async () => {
    const res = await POST(req({ body: JSON.stringify({ ok: "false", at: "2026-12-05T00:00:00Z", items: body.items }) }));
    expect(res.status).toBe(400);
    expect(mocked).not.toHaveBeenCalled();
  });

  it("400 for invalid at", async () => {
    mocked.mockRejectedValue(new Error("invalid at"));
    expect((await POST(req())).status).toBe(400);
  });

  it("413 when body is too large", async () => {
    const res = await POST(req({ headers: { "content-length": String(6 * 1024 * 1024) } }));
    expect(res.status).toBe(413);
    expect(mocked).not.toHaveBeenCalled();
  });

  it("413 for a streamed body without Content-Length", async () => {
    const chunk = new Uint8Array(1024 * 1024);
    let n = 0;
    const stream = new ReadableStream<Uint8Array>({
      pull(c) {
        if (n++ < 7) c.enqueue(chunk);
        else c.close();
      },
    });
    const r = new Request("http://localhost/api/sync/folders", {
      method: "POST",
      body: stream,
      duplex: "half",
      headers: { authorization: `Bearer ${TOKEN}` },
    } as RequestInit);
    expect((await POST(r)).status).toBe(413);
    expect(mocked).not.toHaveBeenCalled();
  });

  it("400 for malformed items, repo not called", async () => {
    const bad = (items: unknown[]) => POST(req({ body: JSON.stringify({ ...body, items }) }));
    expect((await bad([null])).status).toBe(400);
    expect((await bad([{ ...body.items[0], type: "zzz" }])).status).toBe(400);
    expect((await bad([{ ...body.items[0], subs: [1] }])).status).toBe(400);
    expect((await bad([{ ...body.items[0], path: "x".repeat(1001) }])).status).toBe(400);
    expect(mocked).not.toHaveBeenCalled();
  });

  it("accepts lowercase bearer", async () => {
    mocked.mockResolvedValue({ skipped: true, linked: 0, candidates: 0, created: 0, missing: 0 });
    expect((await POST(req({ auth: `bearer ${TOKEN}` }))).status).toBe(200);
  });

  it("500 with generic error for other failures", async () => {
    mocked.mockRejectedValue(new Error("connection refused secret-detail"));
    const res = await POST(req());
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "sync failed" });
  });

  it("200 with counts; applyFolderSync called once", async () => {
    const result = { skipped: false, linked: 1, candidates: 0, created: 0, missing: 0 };
    mocked.mockResolvedValue(result);
    const res = await POST(req());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(result);
    expect(mocked).toHaveBeenCalledTimes(1);
  });
});
