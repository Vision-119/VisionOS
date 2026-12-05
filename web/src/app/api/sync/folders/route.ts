import { timingSafeEqual } from "node:crypto";
import { applyFolderSync } from "../../../../lib/repo/projects";
import type { ZPayload } from "../../../../lib/sales/folderSync";

// Z 드라이브 폴더 목록을 받는 동기화 입구. 세션 게이트(proxy.ts) 밖이므로 Bearer 토큰이 유일한 문.
const MAX_BYTES = 5 * 1024 * 1024;

const json = (body: unknown, status: number) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

function tokenOk(header: string | null, expected: string): boolean {
  const m = /^Bearer (.+)$/.exec(header ?? "");
  if (!m) return false;
  const a = Buffer.from(m[1]);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(request: Request): Promise<Response> {
  const expected = process.env.SYNC_TOKEN;
  if (!expected) return json({ error: "sync not configured" }, 503);
  if (!tokenOk(request.headers.get("authorization"), expected)) return json({ error: "unauthorized" }, 401);

  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > MAX_BYTES) return json({ error: "payload too large" }, 413);
  const raw = await request.text();
  if (Buffer.byteLength(raw) > MAX_BYTES) return json({ error: "payload too large" }, 413);

  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    return json({ error: "invalid JSON" }, 400);
  }
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return json({ error: "invalid payload" }, 400);

  try {
    return json(await applyFolderSync(payload as ZPayload), 200);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "";
    if (msg === "empty payload" || msg === "invalid at") return json({ error: msg }, 400);
    console.error("[sync/folders]", msg || "unknown error");
    return json({ error: "sync failed" }, 500);
  }
}
