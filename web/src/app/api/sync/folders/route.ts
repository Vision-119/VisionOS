import { timingSafeEqual } from "node:crypto";
import { applyFolderSync } from "../../../../lib/repo/projects";
import type { ZPayload } from "../../../../lib/sales/folderSync";
import { TYPES } from "../../../../lib/sales/rules";

// Z 드라이브 폴더 목록을 받는 동기화 입구. 세션 게이트(proxy.ts) 밖이므로 Bearer 토큰이 유일한 문.
const MAX_BYTES = 5 * 1024 * 1024;

const json = (body: unknown, status: number) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

const MAX_ITEMS = 10000;
const isStr = (v: unknown, max: number): v is string => typeof v === "string" && v.length <= max;
const optStr = (v: unknown, max: number) => v === undefined || isStr(v, max);

function itemsOk(items: unknown): boolean {
  if (!Array.isArray(items)) return true; // 모양이 틀린 items 는 planSync 가 empty payload 로 거절
  if (items.length > MAX_ITEMS) return false;
  return items.every((i) => {
    if (!i || typeof i !== "object" || Array.isArray(i)) return false;
    const o = i as Record<string, unknown>;
    return (
      isStr(o.path, 1000) &&
      isStr(o.name, 300) &&
      isStr(o.num, 300) &&
      isStr(o.client, 300) &&
      typeof o.type === "string" &&
      Object.hasOwn(TYPES, o.type) &&
      optStr(o.dept, 300) &&
      optStr(o.suffix, 300) &&
      optStr(o.vosProjectId, 300) &&
      (o.subs === undefined || (Array.isArray(o.subs) && o.subs.length <= 1000 && o.subs.every((x) => isStr(x, 300))))
    );
  });
}

/** 본문을 읽으며 크기를 센다. 한도를 넘으면 null (헤더가 없거나 거짓이어도 막힘). */
async function readCapped(request: Request): Promise<string | null> {
  if (!request.body) return "";
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_BYTES) {
      await reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }
  const buf = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) {
    buf.set(c, off);
    off += c.byteLength;
  }
  return new TextDecoder().decode(buf);
}

function tokenOk(header: string | null, expected: string): boolean {
  const m = /^bearer\s+(.+)$/i.exec(header ?? "");
  if (!m) return false;
  const a = Buffer.from(m[1]);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(request: Request): Promise<Response> {
  const expected = process.env.SYNC_TOKEN;
  if (!expected) return json({ error: "sync not configured" }, 503);
  if (!tokenOk(request.headers.get("authorization"), expected)) return json({ error: "unauthorized" }, 401);

  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > MAX_BYTES) return json({ error: "payload too large" }, 413);
  const raw = await readCapped(request);
  if (raw === null) return json({ error: "payload too large" }, 413);

  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    return json({ error: "invalid JSON" }, 400);
  }
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return json({ error: "invalid payload" }, 400);

  if (typeof (payload as { ok?: unknown }).ok !== "boolean") return json({ error: "invalid payload" }, 400);

  if (!itemsOk((payload as { items?: unknown }).items)) return json({ error: "invalid items" }, 400);

  try {
    return json(await applyFolderSync(payload as ZPayload), 200);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "";
    if (msg === "empty payload" || msg === "invalid at") return json({ error: msg }, 400);
    const err = e as { name?: string; code?: string };
    console.error("[sync/folders] failed", err?.name, err?.code); // 메시지·payload 는 남기지 않음
    return json({ error: "sync failed" }, 500);
  }
}
