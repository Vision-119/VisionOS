import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { EmptyState, Loading } from "../../../../../components/ui";
import { lastFolderSync, listProjects } from "../../../../../lib/repo/projects";
import { TABS, type TabKey } from "../../../../../lib/sales/rules";
import { billing, BoardTitle, chip, href, isTab, NO_OWNER, one, ownerOf, Panel, pickYear, SplitStat, Stat, TopBar } from "./_components/board";

export const metadata: Metadata = { title: "영업팀 현황 | 영업본부" };

// /sales — 영업팀 현황 (artifact 「VS 영업본부 현황판」의 홈). 계약된 사업을 수행하는 영업팀의 한눈 보기.
// 숫자·담당자를 누르면 사업 현황판(/sales/projects)의 그 목록으로 간다. 금액은 보여 주지 않는다.
async function Body({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [sp, all, syncedAt] = await Promise.all([searchParams, listProjects(), lastFolderSync()]);
  const { year, years } = pickYear(all, one(sp.year));
  const type = isTab(one(sp.type)) ? (one(sp.type) as TabKey) : "";
  const projects = all.filter((p) => p.year === year);
  const run = projects.filter((p) => p.status === "run");
  const lead = projects.filter((p) => p.status === "lead").length;
  const done = projects.filter((p) => p.status === "done").length;
  const waiting = billing(projects).length;

  // 담당자 현황: 진행 중 사업, 유형으로 거를 수 있음. 미지정은 맨 뒤.
  const runOf = type ? run.filter((p) => p.type === type) : run;
  const byOwner = new Map<string, number>();
  runOf.forEach((p) => byOwner.set(ownerOf(p), (byOwner.get(ownerOf(p)) ?? 0) + 1));
  const owners = [...byOwner.entries()].sort(([a, x], [b, y]) => (a === NO_OWNER ? 1 : b === NO_OWNER ? -1 : y - x || a.localeCompare(b, "ko")));
  const max = Math.max(1, ...owners.map(([, n]) => n));
  const named = owners.filter(([o]) => o !== NO_OWNER).length;

  return (
    <>
      <TopBar
        label="영업팀 현황"
        tabs={[
          { key: "home", label: "홈", href: href("/sales", { year }) },
          { key: "owners", label: "담당자 현황", href: "#owners", count: runOf.length },
          { key: "projects", label: "사업 현황판", href: href("/sales/projects", { year }) },
        ]}
        active="home"
        syncedAt={syncedAt}
        year={year}
        years={years}
        total={projects.length}
        yearHref={(y) => href("/sales", { year: y, type })}
      />
      <BoardTitle eyebrow="비전정보통신 · 영업본부" title="영업팀 현황" />
      {all.length === 0 ? (
        <EmptyState>
          아직 사업이 없습니다. Z: 사업 폴더 동기화(<code>/api/sync/folders</code>)가 한 번 돌면 채워집니다.
        </EmptyState>
      ) : (
        <div className="grid gap-4.5">
          <div className="grid gap-3 lg:grid-cols-[1fr_2.6fr_1fr]">
            <Stat label="진행 중 사업" value={run.length} sub={`영업 중 ${lead} · 완료 ${done}`} href={href("/sales/projects", { year })} />
            <SplitStat
              title="분류별 (전체)"
              cells={TABS.map(([k, label]) => ({
                label,
                value: projects.filter((p) => p.type === k).length,
                sub: `진행 ${run.filter((p) => p.type === k).length}`,
                href: href("/sales/projects", { type: k, year }),
              }))}
            />
            <Stat label="입금 대기" value={waiting} sub="세금계산서 · 대금청구 단계" pay />
          </div>

          <Panel
            id="owners"
            head={
              <div className="flex w-full flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <h2 className="text-[16.5px] font-semibold text-ink">
                    담당자 현황 <span className="ml-1 tabular-nums text-ink-muted">{runOf.length}건</span>
                  </h2>
                  <p className="text-[13px] text-ink-soft">담당자별 진행 중 사업 · 누르면 그 담당자 목록</p>
                </div>
                <div className="flex flex-wrap gap-2 text-xs font-semibold">
                  <span className="rounded-full bg-brand-50 px-3 py-1 text-brand-800 dark:bg-brand-900 dark:text-brand-100">담당자 {named}명</span>
                  <span className="rounded-full bg-sunk px-3 py-1 text-ink-muted">미지정 {byOwner.get(NO_OWNER) ?? 0}</span>
                </div>
              </div>
            }
          >
            <div className="p-4">
            <nav aria-label="유형" className="mb-5 flex flex-wrap gap-2">
              <Link href={href("/sales", { year })} className={chip(type === "")}>
                전체 {run.length}
              </Link>
              {TABS.map(([k, label]) => (
                <Link key={k} href={href("/sales", { year, type: k })} className={chip(type === k)}>
                  {label} {run.filter((p) => p.type === k).length}
                </Link>
              ))}
            </nav>
            {owners.length ? (
              <ul className="grid gap-x-10 gap-y-1 sm:grid-cols-2 xl:grid-cols-3">
                {owners.map(([o, n]) => (
                  <li key={o}>
                    <Link
                      href={href("/sales/projects", { year, type: type || undefined, owner: o })}
                      className="grid grid-cols-[8rem_minmax(0,1fr)_3rem] items-center gap-3 rounded-lg px-2 py-2 hover:bg-sunk"
                    >
                      <span className={`truncate text-[15px] ${o === NO_OWNER ? "text-ink-soft" : "text-ink"}`}>{o}</span>
                      <span className="h-3 overflow-hidden rounded-full bg-sunk">
                        <span className={`block h-full rounded-full ${o === NO_OWNER ? "bg-gray-400" : "bg-brand-600"}`} style={{ width: `${Math.max(4, (n / max) * 100)}%` }} />
                      </span>
                      <span className="text-right text-sm tabular-nums text-ink-muted">{n}건</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState>진행 중인 사업이 없습니다.</EmptyState>
            )}
            </div>
          </Panel>
        </div>
      )}
    </>
  );
}

export default function SalesTeamPage({ searchParams }: PageProps<"/sales">) {
  return (
    <Suspense fallback={<Loading />}>
      <Body searchParams={searchParams} />
    </Suspense>
  );
}
