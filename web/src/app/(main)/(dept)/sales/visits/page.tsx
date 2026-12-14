import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Card, Loading, PageHeader, PlannedBadge } from "../../../../../components/ui";
import { requireUser } from "../../../../../lib/auth";
import { canWriteSales, isAdmin } from "../../../../../lib/permissions";
import { listTargets, listVisits } from "../../../../../lib/repo/visits";
import VisitBoard from "./_components/VisitBoard";

export const metadata: Metadata = { title: "영업기획 현황판 | 영업기획팀" };

// /sales/visits — 영업기획 현황판. 위쪽 세 버튼: 기사 목록 · 영업분석 · 영업보고.
// 「VS영업기획 현황판」 artifact 이식 1단계: 영업보고(방문 기록·계획)만 DB 로 옮겼다. 나머지 둘은 다음 단계.
const MODES = [
  { id: "news", label: "기사 목록" },
  { id: "analysis", label: "영업분석" },
  { id: "report", label: "영업보고" },
] as const;
type Mode = (typeof MODES)[number]["id"];

/** 오늘 (한국 시간) YYYY-MM-DD */
const todayKst = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(new Date());

async function Report() {
  const user = await requireUser();
  const [visits, targets] = await Promise.all([listVisits(), listTargets()]);
  return <VisitBoard visits={visits} targets={targets} today={todayKst()} canWrite={canWriteSales(user)} me={user.email} admin={isAdmin(user)} />;
}

function Coming({ what, items }: { what: string; items: string[] }) {
  return (
    <Card>
      <div className="flex items-center gap-2">
        <h2 className="text-lg font-bold text-ink">{what}</h2>
        <PlannedBadge />
      </div>
      <p className="mt-2 text-sm text-ink-soft">다음 단계에서 옮겨 옵니다. 그때까지는 기존 「VS영업기획 현황판」을 쓰세요.</p>
      <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-ink-muted">
        {items.map((i) => (
          <li key={i}>{i}</li>
        ))}
      </ul>
    </Card>
  );
}

// searchParams 는 요청마다 다른 값이라 Suspense 안에서만 읽는다 (cacheComponents: 바깥 틀은 바로 그려짐).
export default function SalesPlanningPage({ searchParams }: PageProps<"/sales/visits">) {
  return (
    <Suspense fallback={<Loading />}>
      <Body searchParams={searchParams} />
    </Suspense>
  );
}

async function Body({ searchParams }: { searchParams: PageProps<"/sales/visits">["searchParams"] }) {
  const raw = (await searchParams).mode;
  const mode: Mode = MODES.some((m) => m.id === raw) ? (raw as Mode) : "report";

  return (
    <>
      <PageHeader
        crumb="영업본부 · 영업기획팀"
        title="영업기획 현황판"
        action={
          <nav aria-label="화면 전환" className="inline-flex rounded-xl border border-line bg-surface p-1">
            {MODES.map((m) => (
              <Link
                key={m.id}
                href={m.id === "report" ? "/sales/visits" : `/sales/visits?mode=${m.id}`}
                aria-current={mode === m.id ? "page" : undefined}
                className={`rounded-lg px-4 py-2 text-[15px] font-semibold ${mode === m.id ? "bg-ink text-surface" : "text-ink-soft hover:text-ink"}`}
              >
                {m.label}
              </Link>
            ))}
          </nav>
        }
      />
      {mode === "report" && (
        <Suspense fallback={<Loading />}>
          <Report />
        </Suspense>
      )}
      {mode === "news" && <Coming what="기사 목록" items={["매일 오전 수집되는 기사 보관함", "주간 브리핑 · 목록 · 지자체별 · 마인드맵 · 수집 로그", "분류·검색·엑셀 내려받기"]} />}
      {mode === "analysis" && <Coming what="영업분석" items={["날짜별 영업분석 보고서 (A·B·C 등급)", "지자체별 영업 우선순위", "보고서에서 바로 방문 일정 만들기"]} />}
    </>
  );
}
