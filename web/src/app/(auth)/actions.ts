"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  encodePending,
  encodeSession,
  getPendingUser,
  PENDING_COOKIE,
  PENDING_COOKIE_OPTIONS,
  SESSION_COOKIE,
  SESSION_COOKIE_OPTIONS,
} from "../../lib/auth";
import { db, DEMO_PASSWORD } from "../../lib/db";
import { hashPassword, verifyPassword } from "../../lib/password";
import { checkPassword } from "../../lib/passwordRules";

export type LoginState = { error?: string; email?: string } | undefined;

export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const fail = { error: "이메일 또는 비밀번호가 올바르지 않습니다.", email };

  // TODO: verify credentials against the backend API.
  const user = db.users.byEmail(email);
  if (!user) return fail;

  const jar = await cookies();
  const hash = db.users.passwordHash(user.id);

  if (hash) {
    if (!verifyPassword(password, hash)) return fail;
    jar.set(SESSION_COOKIE, encodeSession(user.id), SESSION_COOKIE_OPTIONS);
    redirect("/");
  }

  if (password !== DEMO_PASSWORD) return fail;

  // Test accounts go straight in (they exist only when TEST_ACCOUNTS is enabled).
  if (user.test) {
    jar.set(SESSION_COOKIE, encodeSession(user.id), SESSION_COOKIE_OPTIONS);
    redirect("/");
  }

  // No password chosen yet: the temporary password only unlocks the first-login page.
  jar.set(PENDING_COOKIE, encodePending(user.id), PENDING_COOKIE_OPTIONS);
  redirect("/first-login");
}

export type ChangePasswordState = { error?: string } | undefined;

export async function setFirstPassword(_prev: ChangePasswordState, formData: FormData): Promise<ChangePasswordState> {
  const user = await getPendingUser();
  if (!user) redirect("/login");

  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  if (!checkPassword(password, confirm, user.email).every((r) => r.ok)) {
    return { error: "비밀번호 조건을 모두 만족해 주세요." };
  }

  db.users.setPasswordHash(user.id, hashPassword(password));

  const jar = await cookies();
  jar.delete({ name: PENDING_COOKIE, path: "/" });
  jar.set(SESSION_COOKIE, encodeSession(user.id), SESSION_COOKIE_OPTIONS);
  redirect("/");
}

export async function logout() {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
  jar.delete(PENDING_COOKIE);
  redirect("/login");
}
