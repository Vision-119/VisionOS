import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Icon } from "../../../../../components/shell/Icon";
import { Card, Loading, PageHeader, PlannedBadge } from "../../../../../components/ui";
import { today } from "../../../../../lib/date";
import { listTargets, listVisits } from "../../../../../lib/repo/visits";
import { dday, isPending, visitStats } from "../../../../../lib/sales/visits";
import type { IconName } from "../../../../../lib/menu";

export const metadata: Metadata = { title: "영업 현황판 | 영업기획팀" };

// /sales/planning — 영업 현황판. 영업기획 = 새 사업을 찾는 일 전체:
// 자료(기사 목록·공공 API·예산안 …) → 영업분석(보고 갈지 결정) → 영업보고(방문·기록) → 계약되면 영업팀(사업 현황판)이 수행.
// 자료는 영업분석의 근거로만 쓴다 (따로 보는 화면이 아님).
const SOURCES: { label: string; icon: IconName; what: string }[] = [
  { label: "기사 목록", icon: "doc", what: "매일 오전 수집" },
  { label: "공공 API", icon: "gov", what: "입찰공고·사전규격·발주계획" },
  { label: "예산안", icon: "wallet", what: "지자체 조명 관련 예산" },
];

const Arrow = () => (
  <span aria-hidden className="hidden items-center justify-center text-ink-soft lg:flex">
    <Icon name="chevron" className="size-5" />
  </span>
);

async function Body() {
  const [visits, targets, day] = await Promise.all([listVisits(), listTargets(), today()]);
  const vs = visitStats(visits, day);
  const stage = { 영업중: 0, 계약: 0, 중단: 0 };
  targets.forEach((t) => stage[t.stage]++);
  const upcoming = visits
    .filter((v) => isPending(v.status) && v.date && v.date >= day)
    .sort((a, b) => (a.date! < b.date! ? -1 : 1))
    .slice(0, 8);

  return (
    <div className="grid gap-5">
      {/* 흐름: 영업분석(자료가 근거) → 영업보고 → 영업팀 */}
      <div className="grid gap-3 lg:grid-cols-[1.4fr_auto_1fr_auto_0.8fr]">
        <Card title="1. 영업분석" aside={<Link href="/sales/planning/analysis" className="underline underline-offset-2">열기</Link>}>
          <p className="flex items-center gap-2 text-sm text-ink">
            지자체별 영업 대상을 보고 갈지 정합니다. <PlannedBadge />
          </p>
          <p className="mt-3 mb-1 text-xs font-semibold text-ink-soft">근거 자료</p>
          <ul className="grid gap-1">
            {SOURCES.map((f) => (
              <li key={f.label} className="flex items-center gap-2 text-xs text-ink-muted">
                <Icon name={f.icon} className="size-3.5 shrink-0" />
                <span className="font-medium text-ink">{f.label}</span>
                <span className="truncate">{f.what}</span>
              </li>
            ))}
          </ul>
        </Card>
        <Arrow />
        <Card title="2. 영업보고" aside={<Link href="/sales/planning/report" className="underline underline-offset-2">열기</Link>}>
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <dt className="text-xs text-ink-soft">예정 방문</dt>
              <dd className="text-xl font-bold tabular-nums text-ink">{vs.upcoming}건</dd>
            </div>
            <div>
              <dt className="text-xs text-ink-soft">이번 달 방문</dt>
              <dd className="text-xl font-bold tabular-nums text-ink">{vs.doneThisMonth}건</dd>
            </div>
            <div>
              <dt className="text-xs text-ink-soft">영업 중 기관</dt>
              <dd className="text-xl font-bold tabular-nums text-ink">{stage.영업중}곳</dd>
            </div>
            <div>
              <dt className="text-xs text-ink-soft">후속 조치</dt>
              <dd className="text-xl font-bold tabular-nums text-ink">{vs.followUps}건</dd>
            </div>
          </dl>
        </Card>
        <Arrow />
        <Card title="3. 계약 → 영업팀" aside={<Link href="/sales/projects" className="underline underline-offset-2">사업 현황판</Link>}>
          <p className="text-xl font-bold tabular-nums text-ink">{stage.계약}곳</p>
          <p className="mt-1 text-xs text-ink-soft">계약된 기관은 영업팀이 사업 현황판에서 수행합니다.</p>
        </Card>
      </div>

      <Card title="다가오는 방문" aside={<Link href="/sales/planning/report" className="underline underline-offset-2">영업보고</Link>}>
        {upcoming.length ? (
          <ul>
            {upcoming.map((v) => (
              <li key={v.id}>
                <Link href="/sales/planning/report" className="-mx-3 flex items-center gap-3 rounded-lg px-3 py-2 hover:bg-sunk">
                  <span className="w-14 shrink-0 text-xs font-semibold tabular-nums text-ink-muted">{dday(v.date!, day)}</span>
                  <span className="min-w-0 flex-1 truncate text-sm text-ink">
                    {v.org}
                    {v.dept ? ` ${v.dept}` : ""}
                  </span>
                  <span className="shrink-0 text-xs text-ink-soft">
                    {v.region} · {v.status}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-ink-soft">예정된 방문이 없습니다.</p>
        )}
      </Card>
    </div>
  );
}

export default function SalesPlanningPage() {
  return (
    <>
      <PageHeader
        crumb="영업본부 · 영업기획팀"
        title="영업 현황판"
        description="기사·공공 API·예산안을 근거로 한 영업분석을 보고 갈 곳을 정하고, 영업보고에서 방문·기록합니다."
      />
      <Suspense fallback={<Loading />}>
        <Body />
      </Suspense>
    </>
  );
}
