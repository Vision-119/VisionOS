import { NextResponse, type NextRequest } from "next/server";
import { PENDING_COOKIE, SESSION_COOKIE } from "./lib/session";

const LOGIN = "/login";
const FIRST_LOGIN = "/first-login";

// Optimistic auth check: redirect based on presence of the cookies. Pages verify the signatures.
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const loggedIn = request.cookies.has(SESSION_COOKIE);
  const pending = request.cookies.has(PENDING_COOKIE);
  const go = (path: string) => NextResponse.redirect(new URL(path, request.url));

  if (loggedIn) return pathname === LOGIN || pathname === FIRST_LOGIN ? go("/") : NextResponse.next();
  if (pathname === LOGIN) return NextResponse.next();
  if (pathname === FIRST_LOGIN) return pending ? NextResponse.next() : go(LOGIN);
  return go(LOGIN);
}

export const config = {
  // Skip Next internals, API routes and static files in /public.
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
