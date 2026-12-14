import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { Role, User } from "../types";
import { getUserById } from "./repo/users";
import { testAccountById } from "./testAccounts";
import { getTeam } from "./org";
import { PENDING_COOKIE, SESSION_COOKIE } from "./session";

export { PENDING_COOKIE, SESSION_COOKIE };

/** A signed-in user: a person from the database (uuid), or a development test account (test-…). */
async function loadUser(userId: string): Promise<User | null> {
  return userId.startsWith("test-") ? testAccountById(userId) : getUserById(userId);
}

// Cookies hold `<userId>.<hmac>` so users can't forge another user's (e.g. an admin's) session.
// The purpose is part of the signed value, so a pending (first-login) cookie can't be reused as a session.
// Production refuses to sign or check any cookie without a real SESSION_SECRET (at least 32 characters):
// anyone who knows a fallback could forge an admin session. Checked on use, not at import, so `next build`
// still works on a machine without the secret.
function secret(): string {
  const s = process.env.SESSION_SECRET ?? "";
  if (s.length >= 32) return s;
  if (process.env.NODE_ENV === "production") {
    throw new Error("SESSION_SECRET is missing or shorter than 32 characters — set it in the deployment environment.");
  }
  return s || "dev-only-insecure-secret";
}

type Purpose = "session" | "pending";

const sign = (purpose: Purpose, value: string) =>
  createHmac("sha256", secret()).update(`${purpose}:${value}`).digest("base64url");

const encode = (purpose: Purpose, userId: string) => `${userId}.${sign(purpose, userId)}`;

function decode(purpose: Purpose, raw: string): string | null {
  const dot = raw.lastIndexOf(".");
  if (dot < 0) return null;
  const userId = raw.slice(0, dot);
  const given = Buffer.from(raw.slice(dot + 1));
  const expected = Buffer.from(sign(purpose, userId));
  return given.length === expected.length && timingSafeEqual(given, expected) ? userId : null;
}

export const encodeSession = (userId: string) => encode("session", userId);
export const encodePending = (userId: string) => encode("pending", userId);

export const SESSION_COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: 60 * 60 * 8,
} as const;

export const PENDING_COOKIE_OPTIONS = { ...SESSION_COOKIE_OPTIONS, maxAge: 60 * 15 } as const;

/** The account that actually signed in, ignoring 직원 화면 미리보기. Use it only to start or stop a preview. */
export async function getRealSession(): Promise<User | null> {
  const raw = (await cookies()).get(SESSION_COOKIE)?.value;
  const userId = raw ? decode("session", raw) : null;
  return userId ? loadUser(userId) : null;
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
  const raw = (await cookies()).get(PENDING_COOKIE)?.value;
  const userId = raw ? decode("pending", raw) : null;
  return userId ? loadUser(userId) : null;
}

/** For server actions and protected content: the current user, or redirect to login. */
export async function requireUser(): Promise<User> {
  const user = await getSession();
  if (!user) redirect("/login");
  return user;
}
