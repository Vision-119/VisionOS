"use server";

import { requireUser } from "../../../../../lib/auth";
import { DB_UNAVAILABLE } from "../../../../../lib/repo/projects";
import { fileIndexInfo, searchFiles, type FileHit, type FileMode } from "../../../../../lib/repo/files";

// 홈 「서버 검색」 팝업이 부르는 서버 액션. 로그인한 사람만. 읽기만 한다.

export type ServerSearchState =
  | { ok: true; total: number; capped: boolean; rows: FileHit[] }
  | { ok: false; error: string };

const MODES: FileMode[] = ["all", "dirs", "files"];

function errorText(e: unknown) {
  return (e as Error)?.message === DB_UNAVAILABLE
    ? "데이터베이스에 연결할 수 없습니다. 잠시 뒤 다시 시도하세요."
    : "검색하지 못했습니다. 잠시 뒤 다시 시도하세요.";
}

export async function searchServerFiles(input: { q: string; year?: number | null; mode?: string; inPath?: boolean }): Promise<ServerSearchState> {
  await requireUser();
  const q = String(input?.q ?? "").slice(0, 200);
  const year = Number.isInteger(input?.year) && Number(input.year) >= 2000 && Number(input.year) <= 2100 ? Number(input.year) : null;
  const mode = MODES.includes(input?.mode as FileMode) ? (input.mode as FileMode) : "all";
  try {
    const r = await searchFiles({ q, year, mode, inPath: Boolean(input?.inPath) });
    return { ok: true, ...r };
  } catch (e) {
    console.error("[server-search] search failed", (e as { name?: string })?.name, (e as { code?: string })?.code);
    return { ok: false, error: errorText(e) };
  }
}

export async function serverIndexInfo(): Promise<{ years: number[]; seenAt: string | null; count: number } | null> {
  await requireUser();
  try {
    return await fileIndexInfo();
  } catch (e) {
    console.error("[server-search] info failed", (e as { name?: string })?.name, (e as { code?: string })?.code);
    return null;
  }
}
