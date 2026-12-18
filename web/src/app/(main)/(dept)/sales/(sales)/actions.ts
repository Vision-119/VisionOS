"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "../../../../../lib/auth";
import { canWriteSales } from "../../../../../lib/permissions";
import { TEST_READONLY, testWriteBlocked } from "../../../../../lib/testWrites";
import { addComment, createProject, linkCandidate } from "../../../../../lib/repo/projects";
import { TYPES, type ArtifactType } from "../../../../../lib/sales/rules";

export type ActionState = { ok?: boolean; error?: string } | undefined;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NO_WRITE = "영업본부만 쓸 수 있습니다.";

export async function addCommentAction(projectId: string, _prev: ActionState, form: FormData): Promise<ActionState> {
  const user = await requireUser();
  if (!canWriteSales(user)) return { error: NO_WRITE };
  if (testWriteBlocked(user)) return { error: TEST_READONLY };
  if (!UUID.test(projectId)) return { error: "사업을 찾을 수 없습니다." };
  const text = String(form.get("text") ?? "").trim();
  if (!text) return { error: "내용을 입력하세요." };
  if (text.length > 2000) return { error: "2,000자 이내로 입력하세요." };
  try {
    await addComment(projectId, text, { email: user.email, name: user.name });
  } catch (e) {
    console.error("[sales] addComment failed", (e as { name?: string })?.name, (e as { code?: string })?.code);
    return { error: "저장하지 못했습니다. 잠시 뒤 다시 시도하세요." };
  }
  revalidatePath(`/sales/projects/${projectId}`);
  revalidatePath("/sales");
  return { ok: true };
}

export async function linkCandidateAction(projectId: string): Promise<ActionState> {
  const user = await requireUser();
  if (!canWriteSales(user)) return { error: NO_WRITE };
  if (testWriteBlocked(user)) return { error: TEST_READONLY };
  if (!UUID.test(projectId)) return { error: "사업을 찾을 수 없습니다." };
  try {
    await linkCandidate(projectId, { email: user.email, name: user.name });
  } catch (e) {
    console.error("[sales] linkCandidate failed", (e as { name?: string })?.name, (e as { code?: string })?.code);
    return { error: "연결하지 못했습니다. 연결 후보가 이미 처리됐는지 확인하세요." };
  }
  revalidatePath(`/sales/projects/${projectId}`);
  revalidatePath("/sales");
  return { ok: true };
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const field = (form: FormData, k: string) => String(form.get(k) ?? "").trim();
const validDate = (s: string) => !s || (DATE.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s);

export async function createProjectAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const user = await requireUser();
  if (!canWriteSales(user)) return { error: NO_WRITE };
  if (testWriteBlocked(user)) return { error: TEST_READONLY };

  const type = field(form, "type");
  const client = field(form, "client");
  const name = field(form, "name");
  const contractNo = field(form, "contractNo");
  const contractDate = field(form, "contractDate");
  const dueDate = field(form, "dueDate");
  const contractor = field(form, "contractor");
  const person = field(form, "contactPerson");
  const phone = field(form, "contactPhone");

  if (!Object.hasOwn(TYPES, type)) return { error: "사업 유형을 선택하세요." };
  if (!client) return { error: "발주처를 입력하세요." };
  if (!name) return { error: "사업명을 입력하세요." };
  if ([client, name, contractNo, contractor, person, phone].some((v) => v.length > 200)) {
    return { error: "각 항목은 200자 이내로 입력하세요." };
  }
  if (!validDate(contractDate) || !validDate(dueDate)) return { error: "날짜는 YYYY-MM-DD 형식으로 입력하세요." };

  let result;
  try {
    result = await createProject(
      {
        type: type as ArtifactType,
        lead: form.get("lead") === "on",
        client,
        name,
        contractNo: contractNo || undefined,
        contractDate: contractDate || undefined,
        dueDate: dueDate || undefined,
        contractor: contractor || undefined,
        clientContact: person || phone ? { ...(person && { person }), ...(phone && { phone }) } : undefined,
      },
      { email: user.email, name: user.name },
    );
  } catch (e) {
    console.error("[sales] createProject failed", (e as { name?: string })?.name, (e as { code?: string })?.code);
    return { error: "저장하지 못했습니다. 잠시 뒤 다시 시도하세요." };
  }
  if (!result.ok) return { error: "이미 등록된 계약번호입니다." };
  revalidatePath("/sales");
  redirect(`/sales/projects/${result.id}`);
}
