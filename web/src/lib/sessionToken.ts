// 로그인 쿠키 값: `<userId>.<sessionVersion>.<만료 unix 초>.<hmac>`.
// - 서명에 용도(session·pending)가 들어가서, 첫 로그인용 쿠키를 로그인 쿠키로 쓸 수 없다.
// - 만료 시각이 서명 안에 있어서, 쿠키 값을 복사해 둬도 그 시각이 지나면 서버가 받지 않는다.
// - sessionVersion 이 DB(app_user.session_version)와 다르면 받지 않는다 → 비밀번호 초기화 등으로 모든 로그인을 끝낼 수 있다.
// next/headers 나 DB 를 쓰지 않는 순수 모듈이라 테스트에서 바로 부른다.
import { createHmac, timingSafeEqual } from "node:crypto";

/** 「로그인 유지」를 끈 로그인: 브라우저를 닫으면 쿠키가 사라지고, 서버는 12시간 뒤 받지 않는다. */
export const SESSION_TTL_SEC = 60 * 60 * 12;
/** 「로그인 유지」를 켠 로그인: 30일. */
export const REMEMBER_TTL_SEC = 60 * 60 * 24 * 30;
/** 임시 비밀번호로 들어와 새 비밀번호를 정하는 시간. */
export const PENDING_TTL_SEC = 60 * 15;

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

export type Purpose = "session" | "pending";
export type TokenClaims = { userId: string; version: number; exp: number };

const sign = (purpose: Purpose, payload: string) =>
  createHmac("sha256", secret()).update(`${purpose}:${payload}`).digest("base64url");

export function encodeToken(purpose: Purpose, userId: string, version: number, ttlSec: number, now = Date.now()): string {
  const exp = Math.floor(now / 1000) + ttlSec;
  const payload = `${userId}.${version}.${exp}`;
  return `${payload}.${sign(purpose, payload)}`;
}

/** The claims of a genuine, unexpired token for this purpose, or null. */
export function decodeToken(purpose: Purpose, raw: string, now = Date.now()): TokenClaims | null {
  const parts = raw.split(".");
  if (parts.length < 4) return null;
  const sig = parts.pop()!;
  const exp = Number(parts.pop());
  const version = Number(parts.pop());
  const userId = parts.join(".");
  if (!userId || !Number.isInteger(version) || !Number.isInteger(exp)) return null;

  const given = Buffer.from(sig);
  const expected = Buffer.from(sign(purpose, `${userId}.${version}.${exp}`));
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  if (exp * 1000 <= now) return null;
  return { userId, version, exp };
}
