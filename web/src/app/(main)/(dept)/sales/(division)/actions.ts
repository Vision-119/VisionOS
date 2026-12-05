"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "../../../../../lib/auth";
import { canWriteSales } from "../../../../../lib/permissions";
import { addComment, linkCandidate } from "../../../../../lib/repo/projects";

export type ActionState = { ok?: boolean; error?: string } | undefined;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NO_WRITE = "영업본부만 쓸 수 있습니다.";

export async function addCommentAction(projectId: string, _prev: ActionState, form: FormData): Promise<ActionState> {
  const user = await requireUser();
  if (!canWriteSales(user)) return { error: NO_WRITE };
  if (!UUID.test(projectId)) return { error: "사업을 찾을 수 없습니다." };
  const text = String(form.get("text") ?? "").trim();
  if (!text) return { error: "내용을 입력하세요." };
  if (text.length > 2000) return { error: "2,000자 이내로 입력하세요." };
  try {
    await addComment(projectId, text, { email: user.email, name: user.name });
  } catch (e) {
    console.error("[sales] addComment", e);
    return { error: "저장하지 못했습니다. 잠시 뒤 다시 시도하세요." };
  }
  revalidatePath(`/sales/projects/${projectId}`);
  revalidatePath("/sales");
  return { ok: true };
}

export async function linkCandidateAction(projectId: string): Promise<ActionState> {
  const user = await requireUser();
  if (!canWriteSales(user)) return { error: NO_WRITE };
  if (!UUID.test(projectId)) return { error: "사업을 찾을 수 없습니다." };
  try {
    await linkCandidate(projectId, { email: user.email, name: user.name });
  } catch (e) {
    console.error("[sales] linkCandidate", e);
    return { error: "연결하지 못했습니다. 연결 후보가 이미 처리됐는지 확인하세요." };
  }
  revalidatePath(`/sales/projects/${projectId}`);
  revalidatePath("/sales");
  return { ok: true };
}
