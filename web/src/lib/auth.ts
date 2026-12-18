import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import type { Role, User } from "../types";
import { getUserById } from "./repo/users";
import { testAccountById } from "./testAccounts";
import { getTeam } from "./org";
import { PENDING_COOKIE, SESSION_COOKIE } from "./session";
import { decodeToken, encodeToken, PENDING_TTL_SEC, REMEMBER_TTL_SEC, SESSION_TTL_SEC, type Purpose } from "./sessionToken";

export { PENDING_COOKIE, SESSION_COOKIE };

/** Development test accounts are not in the database: their session version is always 0. */
export const TEST_SESSION_VERSION = 0;

/** A signed-in user, if the cookie's session version still matches (a password reset or status change bumps it). */
async function loadUser(userId: string, version: number): Promise<User | null> {
  if (userId.startsWith("test-")) return version === TEST_SESSION_VERSION ? testAccountById(userId) : null;
  const user = await getUserById(userId);
  return user && user.sessionVersion === version ? user : null;
}

const COOKIE_BASE = {
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
  path: "/",
} as const;

/** The login cookie. 「로그인 유지」 off: a browser-session cookie the server accepts for 12 hours; on: 30 days. */
export function sessionCookie(userId: string, version: number, remember: boolean) {
  const ttl = remember ? REMEMBER_TTL_SEC : SESSION_TTL_SEC;
  return {
    name: SESSION_COOKIE,
    value: encodeToken("session", userId, version, ttl),
    ...COOKIE_BASE,
    ...(remember ? { maxAge: ttl } : {}),
  };
}

/** The first-login cookie (temporary password accepted, new password not chosen yet). */
export function pendingCookie(userId: string, version: number) {
  return {
    name: PENDING_COOKIE,
    value: encodeToken("pending", userId, version, PENDING_TTL_SEC),
    ...COOKIE_BASE,
    maxAge: PENDING_TTL_SEC,
  };
}

/** 직원 화면 미리보기 cookie: only ever read for an admin's valid session, so its own lifetime matters little. */
export const PREVIEW_COOKIE_OPTIONS = { ...COOKIE_BASE, maxAge: 60 * 60 * 8 } as const;

async function userFromCookie(name: string, purpose: Purpose): Promise<User | null> {
  const raw = (await cookies()).get(name)?.value;
  if (!raw) return null;
  // Checking the expiry reads the clock: with Cache Components that must happen at request time, not while prerendering.
  await connection();
  const claims = decodeToken(purpose, raw);
  return claims ? loadUser(claims.userId, claims.version) : null;
}

/** The account that actually signed in, ignoring 직원 화면 미리보기. Use it only to start or stop a preview. */
export async function getRealSession(): Promise<User | null> {
  return userFromCookie(SESSION_COOKIE, "session");
}

/* ── 직원 화면 미리보기 (관리자 전용) ──
 * A 관리자 picks a department and a role (팀원·팀장); every page then treats them as that department's
 * staff: same sidebar, menus, colours and permissions. Their own id is kept, so anything they do is
 * still recorded under their name. The cookie only ever lowers rights, and only an admin's session reads it. */
export const PREVIEW_COOKIE = "vos_preview";
export type Preview = { teamId: string; role: Exclude<Role, "admin"> };

export const encodePreview = (p: Preview) => `${p.teamId}:${p.role}`;

function decodePreview(raw: string | undefined): Preview | null {
  const [teamId, role] = (raw ?? "").split(":");
  if (!getTeam(teamId) || (role !== "leader" && role !== "member")) return null;
  return { teamId, role };
}

/** The preview in effect, or null. Ignored unless the real signed-in user is an admin. */
export async function getPreview(): Promise<Preview | null> {
  const real = await getRealSession();
  if (!real || real.role !== "admin") return null;
  return decodePreview((await cookies()).get(PREVIEW_COOKIE)?.value);
}

/** The current user as pages should see them: during a preview, the admin as that department's staff. */
export async function getSession(): Promise<User | null> {
  const real = await getRealSession();
  if (!real || real.role !== "admin") return real;
  const preview = decodePreview((await cookies()).get(PREVIEW_COOKIE)?.value);
  // A preview never keeps 수퍼관리자 rights: it shows an ordinary 팀원·팀장.
  return preview ? { ...real, role: preview.role, teamId: preview.teamId, superAdmin: false } : real;
}

/** The user who signed in with the temporary password and still has to choose a new one. */
export async function getPendingUser(): Promise<User | null> {
  return userFromCookie(PENDING_COOKIE, "pending");
}

/** Clears the login cookies and shows the login page (a route handler: pages can't delete cookies). */
export const SIGNOUT_PATH = "/api/auth/signout";

/** For server actions and protected content: the current user, or redirect to login.
 * A cookie that is still there but no longer valid (expired, password reset, retired) goes through
 * SIGNOUT_PATH first; otherwise the proxy would see the cookie and send /login straight back here. */
export async function requireUser(): Promise<User> {
  const user = await getSession();
  if (user) return user;
  redirect((await cookies()).has(SESSION_COOKIE) ? SIGNOUT_PATH : "/login");
}
