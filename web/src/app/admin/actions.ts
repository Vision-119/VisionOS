"use server";

import { refresh } from "next/cache";
import { requireUser } from "../../lib/auth";
import { getTeam } from "../../lib/org";
import { canManageAccess, canManageOrg } from "../../lib/permissions";
import {
  ACCESS_LEVELS,
  createUser,
  findUserByLogin,
  isAdminLevel,
  isUuid,
  levelOf,
  resetPassword,
  updateAccess,
  type UserStatus,
} from "../../lib/repo/users";
import { TEST_READONLY, testWriteBlocked } from "../../lib/testWrites";
import type { AccessLevel, User } from "../../types";

const STATUSES: UserStatus[] = ["active", "leave", "retired"];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SUPER_ONLY = "관리자·수퍼관리자의 권한과 정보는 수퍼관리자만 바꿀 수 있습니다.";

export type AdminFormState = { ok?: string; error?: string } | undefined;

type Acting = { id: string | null; self: string; user: User };

/** The acting 관리자, or an error to show. Their id goes to the audit log (test accounts have none). */
async function admin(denied: string): Promise<Acting | { error: string }> {
  const actor = await requireUser();
  if (!canManageOrg(actor)) return { error: denied };
  if (testWriteBlocked(actor)) return { error: TEST_READONLY };
  return { id: isUuid(actor.id) ? actor.id : null, self: actor.id, user: actor };
}

/**
 * 관리자 may manage 팀장·멤버 only. Making someone 관리자/수퍼관리자, or touching a 관리자/수퍼관리자 at all
 * (level, department, status, password), needs a 수퍼관리자 — otherwise a 관리자 could reset a 수퍼관리자's
 * password and sign in as them.
 */
const needsSuper = (current: AccessLevel | null, next: AccessLevel | null) =>
  (!!current && isAdminLevel(current)) || (!!next && isAdminLevel(next));

function readAccess(form: FormData): { level: AccessLevel; teamId: string | null } | string {
  const level = String(form.get("level")) as AccessLevel;
  const teamId = String(form.get("teamId") ?? "") || null;
  if (!ACCESS_LEVELS.includes(level)) return "권한 등급을 골라 주세요.";
  if (teamId && !getTeam(teamId)) return "소속을 다시 골라 주세요.";
  // 팀장·멤버 must belong to a team; 관리자 may sit above the org chart.
  if (!isAdminLevel(level) && !teamId) return "관리자가 아니면 소속이 있어야 합니다.";
  return { level, teamId };
}

const message = (e: unknown) =>
  (e as Error).message === "LAST_SUPER_ADMIN"
    ? "재직 중인 수퍼관리자가 한 명은 있어야 합니다."
    : (e as { code?: string }).code === "23505"
      ? "이미 등록된 이메일입니다."
      : "저장하지 못했습니다. 잠시 후 다시 시도해 주세요.";

export async function updateUserAction(userId: string, _prev: AdminFormState, form: FormData): Promise<AdminFormState> {
  const a = await admin("관리자만 바꿀 수 있습니다.");
  if ("error" in a) return a;
  if (!isUuid(userId)) return { error: "테스트 계정은 바꿀 수 없습니다." };
  const access = readAccess(form);
  if (typeof access === "string") return { error: access };
  const status = String(form.get("status") ?? "active") as UserStatus;
  if (!STATUSES.includes(status)) return { error: "상태를 골라 주세요." };
  // Don't let anyone lock themselves out or raise themselves.
  if (userId === a.self && (access.level !== (await levelOf(userId)) || status !== "active")) return { error: "내 권한·상태는 바꿀 수 없습니다." };
  if (needsSuper(await levelOf(userId), access.level) && !canManageAccess(a.user)) return { error: SUPER_ONLY };
  try {
    await updateAccess(userId, { ...access, status }, a.id);
  } catch (e) {
    return { error: message(e) };
  }
  refresh();
  return { ok: "저장했습니다." };
}

export async function resetPasswordAction(userId: string): Promise<AdminFormState> {
  const a = await admin("관리자만 할 수 있습니다.");
  if ("error" in a) return a;
  if (!isUuid(userId)) return { error: "테스트 계정은 바꿀 수 없습니다." };
  if (needsSuper(await levelOf(userId), null) && !canManageAccess(a.user)) return { error: SUPER_ONLY };
  await resetPassword(userId, a.id);
  refresh();
  return { ok: "초기화했습니다. 임시 비밀번호로 로그인해 새 비밀번호를 만들게 됩니다." };
}

export async function createUserAction(_prev: AdminFormState, form: FormData): Promise<AdminFormState> {
  const a = await admin("관리자만 추가할 수 있습니다.");
  if ("error" in a) return a;
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const name = String(form.get("name") ?? "").trim();
  if (!EMAIL.test(email)) return { error: "이메일을 확인해 주세요." };
  if (!name) return { error: "이름을 적어 주세요." };
  const access = readAccess(form);
  if (typeof access === "string") return { error: access };
  if (needsSuper(null, access.level) && !canManageAccess(a.user)) return { error: SUPER_ONLY };
  if (await findUserByLogin(email)) return { error: "이미 등록된 이메일입니다." };
  try {
    await createUser(
      { email, name, position: String(form.get("position") ?? ""), ext: String(form.get("ext") ?? ""), ...access },
      a.id,
    );
  } catch (e) {
    return { error: message(e) };
  }
  refresh();
  return { ok: `${name} 님을 추가했습니다. 임시 비밀번호로 처음 로그인합니다.` };
}
