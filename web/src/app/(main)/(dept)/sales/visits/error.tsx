"use client";

import { secondaryButton } from "../../../../../components/ui";

// 영업기획 현황판에서 서버 오류가 나면 "불러오는 중…" 에 멈추지 않고 이 안내를 보여 준다.
// 운영 빌드에서는 error.message 가 가려지므로, DB 연결 문제인지는 개발 중에만 구분된다.
export default function VisitsError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const dbDown = error.message === "DB_UNAVAILABLE";
  return (
    <div className="mx-auto max-w-xl rounded-xl border border-line bg-surface p-6 text-sm text-ink">
      <p className="font-semibold">
        {dbDown ? "데이터베이스에 연결할 수 없습니다." : "영업기획 현황판을 불러오지 못했습니다."}
      </p>
      <p className="mt-2 text-ink-soft">
        {dbDown
          ? "개발 PC라면 Docker Desktop과 DB 컨테이너(db 폴더에서 docker compose up -d db)가 켜져 있는지 확인하세요."
          : "잠시 후 다시 시도하세요. 계속되면 관리자에게 알려 주세요."}
        {error.digest && <span className="mt-1 block text-xs">오류 코드: {error.digest}</span>}
      </p>
      <button type="button" onClick={reset} className={`${secondaryButton} mt-4`}>
        다시 시도
      </button>
    </div>
  );
}
