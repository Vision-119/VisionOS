import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { User } from "../types";
import { db } from "./db";
import { PENDING_COOKIE, SESSION_COOKIE } from "./session";

export { PENDING_COOKIE, SESSION_COOKIE };

// Cookies hold `<userId>.<hmac>` so users can't forge another user's (e.g. an admin's) session.
// The purpose is part of the signed value, so a pending (first-login) cookie can't be reused as a session.
const SECRET = process.env.SESSION_SECRET ?? "dev-only-insecure-secret";

type Purpose = "session" | "pending";

const sign = (purpose: Purpose, value: string) =>
  createHmac("sha256", SECRET).update(`${purpose}:${value}`).digest("base64url");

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

export async function getSession(): Promise<User | null> {
  const raw = (await cookies()).get(SESSION_COOKIE)?.value;
  const userId = raw ? decode("session", raw) : null;
  return userId ? (db.users.byId(userId) ?? null) : null;
}

/** The user who signed in with the temporary password and still has to choose a new one. */
export async function getPendingUser(): Promise<User | null> {
  const raw = (await cookies()).get(PENDING_COOKIE)?.value;
  const userId = raw ? decode("pending", raw) : null;
  return userId ? (db.users.byId(userId) ?? null) : null;
}

/** For server actions and protected content: the current user, or redirect to login. */
export async function requireUser(): Promise<User> {
  const user = await getSession();
  if (!user) redirect("/login");
  return user;
}
