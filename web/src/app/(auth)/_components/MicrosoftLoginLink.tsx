"use client";

import type { ReactNode } from "react";
import { KEEP_LOGIN_KEY } from "./LoginForm";

/** The Microsoft sign-in link. Carries the 「로그인 유지」 choice from the form above to the OAuth start route. */
export default function MicrosoftLoginLink({ className, children }: { className: string; children: ReactNode }) {
  return (
    // Plain <a>: this is an API route that redirects to Microsoft, not a page to prefetch.
    <a
      href="/api/auth/microsoft"
      onClick={(e) => {
        if (localStorage.getItem(KEEP_LOGIN_KEY) === "1") e.currentTarget.href = "/api/auth/microsoft?remember=1";
      }}
      className={className}
    >
      {children}
    </a>
  );
}
