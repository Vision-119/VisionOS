import type { Metadata } from "next";
import { Suspense } from "react";
import { db, DEMO_PASSWORD, TEST_ACCOUNTS_ENABLED, USING_EXAMPLE_STAFF } from "../../../lib/db";
import { ROLE_LABEL, teamPath } from "../../../lib/org";
import { microsoftEnabled } from "../../../lib/microsoft";
import AuthCard from "../_components/AuthCard";
import LoginForm from "../_components/LoginForm";

export const metadata: Metadata = { title: "로그인 | Vision119 OS" };

const ERRORS: Record<string, string> = {
  ms_disabled: "Microsoft 로그인이 아직 설정되지 않았습니다.",
  ms_cancelled: "Microsoft 로그인이 취소되었습니다.",
  ms_state: "로그인 세션이 만료되었습니다. 다시 시도해 주세요.",
  ms_failed: "Microsoft 로그인에 실패했습니다. 잠시 후 다시 시도해 주세요.",
  ms_unknown_user: "포털에 등록되지 않은 계정입니다. 관리자에게 문의하세요.",
};

type SearchParams = Promise<{ error?: string }>;

// Reads searchParams (runtime data), so it renders inside <Suspense> and the rest of the page can prerender.
async function LoginError({ searchParams }: { searchParams: SearchParams }) {
  const { error } = await searchParams;
  const message = error ? ERRORS[error] : undefined;
  if (!message) return null;
  return (
    <p role="alert" className="mb-5 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
      {message}
    </p>
  );
}

export default function LoginPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <AuthCard>
        <div className="mt-10" />
        <Suspense fallback={null}>
          <LoginError searchParams={searchParams} />
        </Suspense>

        <LoginForm />

        {microsoftEnabled && (
          <>
            <div className="my-5 flex items-center gap-3 text-xs text-ink-soft">
              <span className="h-px flex-1 bg-gray-200" />
              또는
              <span className="h-px flex-1 bg-gray-200" />
            </div>
            {/* Plain <a>: this is an API route that redirects to Microsoft, not a page to prefetch. */}
            <a
              href="/api/auth/microsoft"
              className="flex h-11 items-center justify-center gap-3 rounded-lg border border-line-strong bg-white font-bold text-ink transition-colors hover:bg-sunk"
            >
              <svg aria-hidden width="18" height="18" viewBox="0 0 21 21">
                <rect x="1" y="1" width="9" height="9" fill="#f25022" />
                <rect x="11" y="1" width="9" height="9" fill="#7fba00" />
                <rect x="1" y="11" width="9" height="9" fill="#00a4ef" />
                <rect x="11" y="11" width="9" height="9" fill="#ffb900" />
              </svg>
              Microsoft 365 계정으로 로그인
            </a>
          </>
        )}

        <p className="mt-7 text-center text-xs text-ink-soft">
          계정 문의 · 경영지원팀 내선 305 · <a href="tel:031-658-8904" className="hover:text-ink">031-658-8904</a>
        </p>

        {(USING_EXAMPLE_STAFF || TEST_ACCOUNTS_ENABLED) && (
          <details className="mt-4 text-xs text-ink-soft">
            <summary className="cursor-pointer">테스트 계정 (비밀번호 {DEMO_PASSWORD})</summary>
            <ul className="mt-2 space-y-1">
              {db.users
                .all()
                .filter((u) => u.test || USING_EXAMPLE_STAFF)
                .map((u) => (
                  <li key={u.id} className="flex justify-between gap-3">
                    <span className="font-mono">{u.email}</span>
                    <span className="shrink-0">
                      {teamPath(u.teamId) || "전사"} · {ROLE_LABEL[u.role]}
                    </span>
                  </li>
                ))}
            </ul>
          </details>
        )}
    </AuthCard>
  );
}
