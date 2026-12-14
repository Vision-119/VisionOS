"use server";

import { revalidatePath } from "next/cache";
import { getRealSession, requireUser } from "../../../../lib/auth";
import { today } from "../../../../lib/date";
import { getTeam } from "../../../../lib/org";
import { ensureAppUser } from "../../../../lib/repo/projects";
import { changeStatus, createRequest, markNotificationsRead, type Actor } from "../../../../lib/repo/requests";
import { isUuid } from "../../../../lib/repo/users";
import { TEST_READONLY, testWriteBlocked } from "../../../../lib/testWrites";
import { canMove, parseNewRequest, REQUEST_STATUSES, sideOf, type RequestStatus } from "../../../../lib/requests";
import type { User } from "../../../../types";

export type RequestActionState = { ok?: boolean; error?: string; message?: string } | undefined;

const FAILED = "저장하지 못했습니다. 잠시 뒤 다시 시도하세요.";

function logFail(what: string, e: unknown) {
  console.error(`[requests] ${what} failed`, (e as { name?: string })?.name, (e as { code?: string })?.code, (e as Error)?.message);
}

/**
 * Who is acting. Rights come from the page user (a 미리보기 lowers them); the record always carries
 * the real person's id and own team, so a preview never sends a request "from" another department.
 */
async function actingAs(): Promise<{ user: User; actor: Actor } | { error: string }> {
  const user = await requireUser();
  const real = (await getRealSession()) ?? user;
  if (testWriteBlocked(real)) return { error: TEST_READONLY };
  // Development test accounts (local DB only) have no directory row: give them a system row so the request has an owner.
  const id = isUuid(real.id) ? real.id : await ensureAppUser({ email: real.email, name: real.name });
  return { user, actor: { id, name: real.name, teamId: real.teamId } };
}

export async function createRequestAction(_prev: RequestActionState, form: FormData): Promise<RequestActionState> {
  const who = await actingAs();
  if ("error" in who) return { error: who.error };
  const { actor } = who;
  const parsed = parseNewRequest(Object.fromEntries(form), await today());
  if ("error" in parsed) return { error: parsed.error };
  const team = getTeam(parsed.value.toTeam);
  if (!team || team.subsidiary) return { error: "받을 수 있는 부서가 아닙니다." };
  try {
    const { code } = await createRequest(parsed.value, actor);
    revalidatePath("/requests");
    revalidatePath("/");
    return { ok: true, message: `${code} 요청을 보냈습니다.` };
  } catch (e) {
    logFail("create", e);
    return { error: FAILED };
  }
}

/** Status buttons: the pressed button sends `to` (접수 · 진행 시작 · 완료 · 지연 · 반려 · 요청 취소). */
export async function changeStatusAction(id: string, _prev: RequestActionState, form: FormData): Promise<RequestActionState> {
  const who = await actingAs();
  if ("error" in who) return { error: who.error };
  const { user, actor } = who;
  const to = String(form.get("to") ?? "");
  if (!isUuid(id) || !REQUEST_STATUSES.includes(to as RequestStatus)) return { error: "알 수 없는 요청입니다." };
  const note = String(form.get("note") ?? "").trim().slice(0, 1000) || null;
  const next = to as RequestStatus;
  if ((next === "delayed" || next === "cancelled") && !note) return { error: "사유를 쓰세요." };
  try {
    const moved = await changeStatus(id, next, note, actor, (from, r) => canMove(from, next, sideOf(user, actor.id, r)));
    if (!moved) return { error: "이미 다른 사람이 처리했거나 바꿀 수 없는 상태입니다. 화면을 새로 고치세요." };
    revalidatePath("/requests");
    revalidatePath("/");
    return { ok: true };
  } catch (e) {
    logFail("status", e);
    return { error: FAILED };
  }
}

/** 🔔 알림: mark one (id) or all read. Uses the real person (알림 belong to them, not to a preview). */
export async function markReadAction(id: number | null): Promise<void> {
  const real = await getRealSession();
  if (!real || !isUuid(real.id)) return;
  if (id !== null && !Number.isSafeInteger(id)) return;
  try {
    await markNotificationsRead(real.id, id);
  } catch (e) {
    logFail("mark read", e);
  }
  revalidatePath("/", "layout");
}
