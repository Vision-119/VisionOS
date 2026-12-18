"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "../../../../../lib/auth";
import { today } from "../../../../../lib/date";
import { canWriteSales, isAdmin } from "../../../../../lib/permissions";
import { TEST_READONLY, testWriteBlocked } from "../../../../../lib/testWrites";
import { createVisit, deleteVisit, setTargetStage, setVisitStatus, updateVisit } from "../../../../../lib/repo/visits";
import { parseVisitInput, T_STAGES, V_REGIONS, V_STATUSES, type TargetStage, type VisitStatus } from "../../../../../lib/sales/visits";

export type VisitActionState = { ok?: boolean; error?: string; status?: VisitStatus; date?: string | null } | undefined;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NO_WRITE = "영업본부만 기록할 수 있습니다.";
const FAILED = "저장하지 못했습니다. 잠시 뒤 다시 시도하세요.";
const GONE = "이미 지워졌거나 없는 기록입니다.";
// 다녀온 기록(완료·못만남)은 더하기만: 작성자 본인과 관리자만 잘못 적은 것을 고친다. 다시 갔으면 새 기록으로 더한다.
const LOCKED = "다녀온 기록은 작성자 본인만 고칠 수 있습니다. 다시 방문했다면 「+ 방문」으로 새 기록을 더하세요.";
const PATH = "/sales/planning"; // 현황판 요약 + 영업보고 (아래 화면 모두)

/** The writer, or the error to show (not 영업본부 · a test account on the shared DB). */
async function writer(): Promise<{ email: string; name: string; admin: boolean } | { error: string }> {
  const user = await requireUser();
  if (!canWriteSales(user)) return { error: NO_WRITE };
  if (testWriteBlocked(user)) return { error: TEST_READONLY };
  return { email: user.email, name: user.name, admin: isAdmin(user) };
}

function logFail(what: string, e: unknown) {
  console.error(`[visits] ${what} failed`, (e as { name?: string })?.name, (e as { code?: string })?.code);
}

/** 새 기록 (id 없음) 또는 수정 (id 있음). */
export async function saveVisitAction(_prev: VisitActionState, form: FormData): Promise<VisitActionState> {
  const actor = await writer();
  if ("error" in actor) return actor;
  const parsed = parseVisitInput(Object.fromEntries(form));
  if ("error" in parsed) return { error: parsed.error };
  const id = String(form.get("id") ?? "");
  if (id && !UUID.test(id)) return { error: GONE };
  try {
    if (id) {
      const r = await updateVisit(id, parsed.value, actor, undefined, actor.admin);
      if (r === "gone") return { error: GONE };
      if (r === "locked") return { error: LOCKED };
    } else {
      await createVisit(parsed.value, actor);
    }
  } catch (e) {
    logFail("save", e);
    return { error: FAILED };
  }
  revalidatePath(PATH, "layout");
  return { ok: true, status: parsed.value.status, date: parsed.value.date };
}

export async function setVisitStatusAction(id: string, status: VisitStatus): Promise<VisitActionState> {
  const actor = await writer();
  if ("error" in actor) return actor;
  if (!UUID.test(id) || !V_STATUSES.includes(status)) return { error: GONE };
  try {
    const r = await setVisitStatus(id, status, actor, undefined, actor.admin);
    if (r === "gone") return { error: GONE };
    if (r === "locked") return { error: LOCKED };
  } catch (e) {
    logFail("status", e);
    return { error: FAILED };
  }
  revalidatePath(PATH, "layout");
  return { ok: true, status };
}

export async function deleteVisitAction(id: string): Promise<VisitActionState> {
  const actor = await writer();
  if ("error" in actor) return actor;
  if (!UUID.test(id)) return { error: GONE };
  try {
    if (!(await deleteVisit(id, actor, undefined, actor.admin))) return { error: "본인이 쓴 기록만 지울 수 있습니다." };
  } catch (e) {
    logFail("delete", e);
    return { error: FAILED };
  }
  revalidatePath(PATH, "layout");
  return { ok: true };
}

/** 기관 영업 단계: 영업중 · 계약 · 중단. 계약이면 그 기관의 방문 이력이 닫힌다(기록은 그대로). */
export async function setTargetStageAction(region: string, org: string, stage: TargetStage, note: string): Promise<VisitActionState> {
  const actor = await writer();
  if ("error" in actor) return actor;
  const o = String(org ?? "").trim();
  if (!o || o.length > 200 || (region && !(V_REGIONS as readonly string[]).includes(region))) return { error: GONE };
  if (!T_STAGES.includes(stage)) return { error: "단계를 고르세요." };
  const n = String(note ?? "").trim().slice(0, 500);
  try {
    await setTargetStage(region, o, stage, n, stage === "영업중" ? null : await today(), actor);
  } catch (e) {
    logFail("stage", e);
    return { error: FAILED };
  }
  revalidatePath(PATH, "layout");
  return { ok: true };
}
