import { NextResponse, type NextRequest } from "next/server";
import { encodeSession, SESSION_COOKIE, SESSION_COOKIE_OPTIONS } from "../../../../../lib/auth";
import { findUserByLogin, recordLogin } from "../../../../../lib/repo/users";
import { exchangeCodeForEmails, MS_STATE_COOKIE, redirectUri, type OAuthState } from "../../../../../lib/microsoft";

// Microsoft redirects here after sign-in. Maps the Microsoft account to a portal user by email.
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const fail = (code: string) => {
    const res = NextResponse.redirect(new URL(`/login?error=${code}`, request.url));
    res.cookies.delete({ name: MS_STATE_COOKIE, path: "/api/auth/microsoft" });
    return res;
  };

  if (params.get("error")) return fail("ms_cancelled");

  let saved: OAuthState | null = null;
  try {
    saved = JSON.parse(request.cookies.get(MS_STATE_COOKIE)?.value ?? "null");
  } catch {}
  const code = params.get("code");
  if (!saved || !code || params.get("state") !== saved.state) return fail("ms_state");

  let emails: string[];
  try {
    emails = await exchangeCodeForEmails(code, saved, redirectUri(request.url));
  } catch (err) {
    console.error("[microsoft login]", err);
    return fail("ms_failed");
  }

  let user = null;
  for (const e of emails) if (!user) user = await findUserByLogin(e);
  if (!user) {
    console.warn("[microsoft login] no portal user for", emails.join(", "));
    return fail("ms_unknown_user");
  }

  await recordLogin(user.id, "microsoft");
  const res = NextResponse.redirect(new URL("/", request.url));
  res.cookies.delete({ name: MS_STATE_COOKIE, path: "/api/auth/microsoft" });
  res.cookies.set(SESSION_COOKIE, encodeSession(user.id), SESSION_COOKIE_OPTIONS);
  return res;
}
