import { NextResponse } from "next/server";
import { PENDING_COOKIE, PREVIEW_COOKIE, SESSION_COOKIE } from "../../../../lib/auth";

// The login cookie is no longer valid (expired, password reset, retired): clear it and show the login page.
// Only clears this browser's own cookies, so there is nothing for another site to abuse.
export async function GET(request: Request) {
  const res = NextResponse.redirect(new URL("/login?error=expired", request.url));
  for (const name of [SESSION_COOKIE, PENDING_COOKIE, PREVIEW_COOKIE]) res.cookies.delete({ name, path: "/" });
  return res;
}
