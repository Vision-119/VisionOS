"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  encodePending,
  encodeSession,
  getPendingUser,
  PENDING_COOKIE,
  PENDING_COOKIE_OPTIONS,
  PREVIEW_COOKIE,
  SESSION_COOKIE,
  SESSION_COOKIE_OPTIONS,
} from "../../lib/auth";
import { hashPassword, verifyPassword } from "../../lib/password";
import { checkPassword } from "../../lib/passwordRules";
import {
  findUserByLogin,
  getPasswordHash,
  LOGIN_WINDOW_MIN,
  loginLocked,
  recordAttempt,
  recordLogin,
  setPasswordHash,
} from "../../lib/repo/users";
import { FIRST_LOGIN_PASSWORD, TEST_PASSWORD, testAccountByEmail } from "../../lib/testAccounts";

export type LoginState = { error?: string; email?: string } | undefined;

/** The caller's IP (first x-forwarded-for hop; Vercel and Caddy set it). Used only to slow down guessing. */
async function clientIp(): Promise<string | null> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || null;
}

export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const fail = { error: "이메일 또는 비밀번호가 올바르지 않습니다.", email };
  const jar = await cookies();

  // Development test accounts (not in the database) go straight in.
  const test = testAccountByEmail(email);
  if (test) {
    if (password !== TEST_PASSWORD) return fail;
    jar.set(SESSION_COOKIE, encodeSession(test.id), SESSION_COOKIE_OPTIONS);
    redirect("/");
  }

  const ip = await clientIp();
  // Too many wrong passwords for this address (or from this IP) lately: refuse without checking.
  if (await loginLocked(email, ip)) {
    await recordAttempt(email, ip, false, "locked");
    return { error: `로그인 실패가 많아 잠시 막았습니다. ${LOGIN_WINDOW_MIN}분 뒤 다시 시도하거나 관리자에게 문의하세요.`, email };
  }

  const user = await findUserByLogin(email);
  if (!user) {
    await recordAttempt(email, ip, false, "unknown");
    return fail;
  }

  const hash = await getPasswordHash(user.id);
  if (hash) {
    if (!verifyPassword(password, hash)) {
      await recordAttempt(email, ip, false, "bad_password");
      return fail;
    }
    await recordAttempt(email, ip, true, null);
    await recordLogin(user.id, "password");
    jar.set(SESSION_COOKIE, encodeSession(user.id), SESSION_COOKIE_OPTIONS);
    redirect("/");
  }

  // No password chosen yet: the temporary password only unlocks the first-login page.
  // In production that needs FIRST_LOGIN_PASSWORD to be set; without it, first login is closed.
  if (!FIRST_LOGIN_PASSWORD) {
    await recordAttempt(email, ip, false, "first_login_closed");
    return { error: "아직 비밀번호가 없는 계정입니다. Microsoft 로그인을 쓰거나 관리자에게 문의하세요.", email };
  }
  if (password !== FIRST_LOGIN_PASSWORD) {
    await recordAttempt(email, ip, false, "bad_password");
    return fail;
  }
  await recordAttempt(email, ip, true, "first_login");
  jar.set(PENDING_COOKIE, encodePending(user.id), PENDING_COOKIE_OPTIONS);
  redirect("/first-login");
}

export type ChangePasswordState = { error?: string } | undefined;

export async function setFirstPassword(_prev: ChangePasswordState, formData: FormData): Promise<ChangePasswordState> {
  const user = await getPendingUser();
  if (!user || user.test) redirect("/login");

  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  if (!checkPassword(password, confirm, user.email).every((r) => r.ok)) {
    return { error: "비밀번호 조건을 모두 만족해 주세요." };
  }

  // Someone may have set it in another tab meanwhile: the pending cookie must not overwrite a real password.
  if (await getPasswordHash(user.id)) redirect("/login");
  await setPasswordHash(user.id, hashPassword(password));
  await recordLogin(user.id, "password");

  const jar = await cookies();
  jar.delete({ name: PENDING_COOKIE, path: "/" });
  jar.set(SESSION_COOKIE, encodeSession(user.id), SESSION_COOKIE_OPTIONS);
  redirect("/");
}

export async function logout() {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
  jar.delete(PENDING_COOKIE);
  jar.delete(PREVIEW_COOKIE);
  redirect("/login");
}
