"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "../../../../lib/auth";
import { screensOf } from "../../../../lib/menu";
import { canEditSharing, saveSharing } from "../../../../lib/sharing";

export type ShareFormState = { ok?: boolean; error?: string } | undefined;

/** Saves a department's 공유용 matrix. Checkbox names are "<screenKey>|<targetTeamId>". */
export async function saveShareSettings(teamId: string, _prev: ShareFormState, formData: FormData): Promise<ShareFormState> {
  const user = await requireUser();
  if (!canEditSharing(user, teamId)) return { error: "이 부서의 팀장 또는 관리자만 바꿀 수 있습니다." };

  const selection: Record<string, string[]> = Object.fromEntries(screensOf(teamId).map((s) => [s.key, []]));
  for (const [name] of formData) {
    const [screenKey, target] = name.split("|");
    if (target && screenKey in selection) selection[screenKey].push(target);
  }

  saveSharing(teamId, selection, `${user.name} ${user.title}`);
  revalidatePath("/", "layout"); // sidebars everywhere show the new 공유 받은 화면
  return { ok: true };
}
