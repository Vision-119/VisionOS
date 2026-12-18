import { NextResponse } from "next/server";
import { authorizeUrl, microsoftEnabled, MS_STATE_COOKIE, newOAuthState, redirectUri } from "../../../../lib/microsoft";

// Starts Microsoft sign-in: remembers state/nonce/PKCE verifier in a short-lived cookie, then redirects.
export async function GET(request: Request) {
  if (!microsoftEnabled) {
    return NextResponse.redirect(new URL("/login?error=ms_disabled", request.url));
  }

  const s = newOAuthState();
  // 「로그인 유지」 chosen on the login page travels with the OAuth state until the callback sets the session.
  const remember = new URL(request.url).searchParams.get("remember") === "1";
  const res = NextResponse.redirect(authorizeUrl(s, redirectUri(request.url)));
  res.cookies.set(MS_STATE_COOKIE, JSON.stringify({ ...s, remember }), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/api/auth/microsoft",
    maxAge: 60 * 10,
  });
  return res;
}
