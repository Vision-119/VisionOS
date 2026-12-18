import Link from "next/link";

// The app frame (sidebar + top bar) lives in components/shell/. These are shared page helpers.

export function NoAccess({
  message = "이 페이지에 접근할 권한이 없습니다.",
  href = "/",
  linkLabel = "홈으로",
}: {
  message?: string;
  href?: string;
  linkLabel?: string;
}) {
  return (
    <div className="rounded-2xl border border-line bg-surface p-8 text-center">
      <p className="font-semibold text-ink">접근 권한 없음</p>
      <p className="mt-2 text-sm text-ink-soft">{message}</p>
      <Link href={href} className="mt-4 inline-block text-sm font-medium text-brand-700 hover:underline dark:text-brand-300">
        {linkLabel}
      </Link>
    </div>
  );
}

export const cardClass = "rounded-2xl border border-line bg-surface p-5";
