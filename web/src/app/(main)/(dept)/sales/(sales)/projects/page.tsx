import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Icon } from "../../../../../../components/shell/Icon";
import { EmptyState, Loading, primaryButton } from "../../../../../../components/ui";
import { requireUser } from "../../../../../../lib/auth";
import { canWriteSales } from "../../../../../../lib/permissions";
import { lastFolderSync, listProjects, type ProjectListItem } from "../../../../../../lib/repo/projects";
import { stagesOf, TABS, TYPES, type TabKey } from "../../../../../../lib/sales/rules";
import { billing, chip, countBadge, href, isTab, NO_OWNER, one, ownerOf, pickYear, SplitStat, Stat, TopBar } from "../_components/board";
import { ClientAvatar, ProjectRow, ROW_COLS, StageCell } from "../_components/ProjectRow";

export const metadata: Metadata = { title: "사업 현황판 | 영업본부" };

// /sales/projects — 사업 현황판. 모양은 artifact 「VS 영업본부 현황판」의 사업 화면을 따른다:
// 맨 위 흰 띠(5유형 탭 · 기준 · 연도) → 숫자 줄 → 업무 순서(플러그인) → 목록 판(상태 탭 · 사업/업체 보기 · 검색 · 담당자 · 표).
// 값은 모두 주소(?type=&st=&owner=&q=&year=&view=)로 주고받는다.

const norm = (s: string) => s.normalize("NFC").toLowerCase();

// 영업본부 업무 순서 (artifact FLOW). 플러그인 명령은 Claude 영업본부 프로젝트에서 쓴다. 새 사업 등록만 이 사이트에 화면이 있다.
const FLOW: { n: string; c: string; d: string; t: TabKey[]; tag: string; href?: string }[] = [
  { n: "견적서", c: "/02-sales-gyeonjeok", d: "견적서 + 거래명세표 (엑셀 · PDF)", t: ["cons", "proc", "svc", "gen", "nap"], tag: "전체" },
  { n: "새 사업 등록", c: "/02-sales-project", d: "Z: 사업 폴더 생성 + 현황판 추가", t: ["cons", "proc", "svc", "gen", "nap"], tag: "전체", href: "/sales/projects/new" },
  { n: "착수계", c: "/02-sales-chaksu", d: "분납서 PDF → 착수서류 일체", t: ["proc"], tag: "물품" },
  { n: "납품계", c: "/02-sales-nabpum", d: "분납서 PDF → 납품서류 일체", t: ["proc"], tag: "물품" },
];

function CompanyCards({ list }: { list: ProjectListItem[] }) {
  const groups = new Map<string, ProjectListItem[]>();
  list.forEach((p) => groups.set(p.client || "발주처 미정", [...(groups.get(p.client || "발주처 미정") ?? []), p]));
  const sorted = [...groups.entries()].sort(([a, x], [b, y]) => y.length - x.length || a.localeCompare(b, "ko"));
  return (
    <div className="grid gap-3.5 bg-sunk p-4 grid-cols-[repeat(auto-fill,minmax(290px,1fr))]">
      {sorted.map(([client, rows]) => (
        <section key={client} className="flex flex-col overflow-hidden rounded-xl border border-line bg-surface">
          <div className="flex items-center gap-2.5 px-4 pt-4 pb-3">
            <ClientAvatar name={client} size="lg" />
            <div className="min-w-0 flex-1">
              <b className="block truncate text-[15px] text-ink">{client}</b>
              <small className="block text-xs text-ink-soft">{rows.length}건</small>
            </div>
          </div>
          <ul className="divide-y divide-line border-t border-line">
            {rows.slice(0, 5).map((p) => (
              <li key={p.id}>
                <Link href={`/sales/projects/${p.id}`} className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-sunk">
                  <span className="min-w-0 flex-1 text-[13px] leading-snug text-ink [display:-webkit-box] [-webkit-box-orient:vertical] [-webkit-line-clamp:2] overflow-hidden">
                    {p.name}
                  </span>
                  <StageCell p={p} />
                </Link>
              </li>
            ))}
          </ul>
          {rows.length > 5 && <p className="mt-auto border-t border-line bg-sunk px-4 py-2 text-xs text-ink-soft">외 {rows.length - 5}건 · 사업 보기에서 검색</p>}
        </section>
      ))}
    </div>
  );
}

async function Board({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [user, sp, all, syncedAt] = await Promise.all([requireUser(), searchParams, listProjects(), lastFolderSync()]);
  const { year, years } = pickYear(all, one(sp.year));
  const type: TabKey = isTab(one(sp.type)) ? (one(sp.type) as TabKey) : TABS[0][0];
  const label = TYPES[type].n;
  const statuses: [string, string][] = [
    ["run", `${label}중`],
    ["lead", "영업 중"],
    ["done", `${label}완료`],
  ];
  const st = statuses.some(([k]) => k === one(sp.st)) ? one(sp.st) : "run";
  const owner = one(sp.owner).slice(0, 60);
  const q = one(sp.q).trim().slice(0, 100);
  const view = one(sp.view) === "co" ? "co" : "list";
  const base = { type, st: st === "run" ? undefined : st, owner, q, year, view: view === "co" ? "co" : undefined };
  const to = (over: Record<string, string | number | undefined>) => href("/sales/projects", { ...base, ...over });

  const inYear = all.filter((p) => p.year === year);
  const ofType = inYear.filter((p) => p.type === type);
  const run = ofType.filter((p) => p.status === "run");
  const stages = stagesOf(type, "run");
  const waiting = billing(ofType).length;

  const inStatus = ofType.filter((p) => p.status === st);
  const needle = norm(q);
  const searched = needle ? inStatus.filter((p) => norm(`${p.projectNo} ${p.client} ${p.dept} ${p.name} ${p.owner}`).includes(needle)) : inStatus;
  const ownerCounts = new Map<string, number>();
  searched.forEach((p) => ownerCounts.set(ownerOf(p), (ownerCounts.get(ownerOf(p)) ?? 0) + 1));
  const ownerList = [...ownerCounts.entries()].sort(([a, x], [b, y]) => (a === NO_OWNER ? 1 : b === NO_OWNER ? -1 : y - x || a.localeCompare(b, "ko")));
  const shown = owner ? searched.filter((p) => ownerOf(p) === owner) : searched;

  return (
    <>
      <TopBar
        label="사업 유형"
        tabs={TABS.map(([k, name, hint]) => ({ key: k, label: name, hint, href: href("/sales/projects", { type: k, year }), count: inYear.filter((p) => p.type === k && p.status === "run").length }))}
        active={type}
        syncedAt={syncedAt}
        year={year}
        years={years}
        total={inYear.length}
        yearHref={(y) => href("/sales/projects", { type, year: y })}
      />

      <div className="grid gap-4.5">
        {/* 숫자 줄 */}
        <div className="grid gap-3 lg:grid-cols-[1fr_2.6fr_1fr]">
          <Stat label={`${label} 진행 중`} value={run.length} sub={`완료 ${ofType.filter((p) => p.status === "done").length}${ofType.some((p) => p.status === "lead") ? ` · 영업 중 ${ofType.filter((p) => p.status === "lead").length}` : ""}`} />
          <SplitStat title={`${label} · 단계별 (진행 중)`} cells={stages.map((st2, i) => ({ label: st2.n, value: run.filter((p) => Math.min(p.stage, stages.length - 1) === i).length }))} />
          <Stat label="입금 대기" value={waiting} sub="세금계산서 · 대금청구 후 미입금" pay />
        </div>

        {/* 영업본부 업무 순서 (플러그인 번호) */}
        <div>
          <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-[15px] font-semibold text-ink">영업본부 업무 순서 (플러그인 번호)</h2>
            <small className="text-[13px] text-ink-soft">명령은 Claude 영업본부 프로젝트에서 씁니다</small>
          </div>
          <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {FLOW.map((f, i) => {
              const on = f.t.includes(type);
              const go = !!f.href;
              const inner = (
                <>
                  <span className="flex flex-wrap items-center gap-2 font-medium text-ink">
                    <i className={`grid size-5.5 place-items-center rounded-full text-xs not-italic ${on ? "bg-button text-button-ink" : "bg-gray-300 text-white"}`}>{i + 1}</i>
                    {f.n}
                    <em className="text-[11px] font-normal not-italic text-ink-soft">{f.tag}</em>
                  </span>
                  <span className="text-[13px] text-ink-muted">{f.d}</span>
                  <span className="text-xs break-all text-ink-soft">{f.c}</span>
                </>
              );
              const cls = `grid gap-0.5 rounded-2xl border bg-surface px-3 py-2.5 ${go ? "border-brand-500 ring-1 ring-brand-500" : "border-line"} ${on ? "" : "opacity-50"}`;
              return (
                <li key={f.n}>
                  {f.href && canWriteSales(user) ? (
                    <Link href={f.href} className={`${cls} hover:bg-sunk`}>
                      {inner}
                    </Link>
                  ) : (
                    <div className={cls}>{inner}</div>
                  )}
                </li>
              );
            })}
          </ol>
        </div>

        {canWriteSales(user) && (
          <div className="flex justify-end">
            <Link href="/sales/projects/new" className={primaryButton}>
              + 새 사업
            </Link>
          </div>
        )}

        {/* 목록 판 */}
        <section className="overflow-clip rounded-2xl border border-line bg-surface">
          <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-2 border-b border-line px-4">
            <nav aria-label="상태" className="flex gap-0.5">
              {statuses.map(([k, name]) => {
                const n = ofType.filter((p) => p.status === k).length;
                if (k === "lead" && !n) return null;
                const on = k === st;
                return (
                  <Link
                    key={k}
                    href={to({ st: k === "run" ? undefined : k, owner: undefined })}
                    aria-current={on ? "page" : undefined}
                    className={`-mb-px flex items-center gap-1.5 border-b-2 px-4 pt-3.5 pb-3 text-[16px] ${on ? "border-brand-600 font-semibold text-ink" : "border-transparent text-ink-soft hover:text-ink"}`}
                  >
                    {name}
                    <span className={countBadge(on, "brand")}>{n}</span>
                  </Link>
                );
              })}
            </nav>
            <div className="mb-2 flex min-w-0 items-center gap-2">
              <span role="group" aria-label="보기 방식" className="flex overflow-hidden rounded-lg border border-line-strong text-[13px]">
                <Link href={to({ view: undefined })} aria-current={view === "list" ? "page" : undefined} className={`px-3 py-1.5 ${view === "list" ? "bg-button text-button-ink" : "bg-surface text-ink-muted hover:bg-sunk"}`}>
                  ☰ 사업
                </Link>
                <Link href={to({ view: "co" })} aria-current={view === "co" ? "page" : undefined} className={`px-3 py-1.5 ${view === "co" ? "bg-button text-button-ink" : "bg-surface text-ink-muted hover:bg-sunk"}`}>
                  ▦ 업체
                </Link>
              </span>
              <form action="/sales/projects" className="min-w-0">
                <input type="hidden" name="type" value={type} />
                <input type="hidden" name="year" value={year} />
                {st !== "run" && <input type="hidden" name="st" value={st} />}
                {view === "co" && <input type="hidden" name="view" value="co" />}
                <label className="relative block">
                  <span className="sr-only">검색</span>
                  <Icon name="search" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-soft" />
                  <input
                    type="search"
                    name="q"
                    defaultValue={q}
                    placeholder="사업번호 · 업체 · 기관 · 사업명 검색"
                    className="h-10 w-72 max-w-full rounded-lg border border-line-strong bg-surface pr-3 pl-9 text-[15px] text-ink"
                  />
                </label>
              </form>
            </div>
          </div>

          {ownerList.length > 0 && (
            <nav aria-label="담당자" className="flex flex-wrap items-center gap-1.5 border-b border-line px-4 py-2.5">
              <b className="mr-1 text-[13px] font-medium text-ink-soft">담당자</b>
              <Link href={to({ owner: undefined })} className={chip(!owner)}>
                전체 <span className="text-xs tabular-nums opacity-80">{searched.length}</span>
              </Link>
              {ownerList.map(([o, n]) => (
                <Link key={o} href={to({ owner: o })} className={chip(owner === o)}>
                  {o} <span className="text-xs tabular-nums opacity-80">{n}</span>
                </Link>
              ))}
            </nav>
          )}

          {view === "co" ? (
            shown.length ? (
              <CompanyCards list={shown} />
            ) : (
              <div className="p-5">
                <EmptyState>조건에 맞는 사업이 없습니다.</EmptyState>
              </div>
            )
          ) : (
            <>
              <div className={`sticky top-0 z-5 hidden gap-x-4 border-b border-line bg-sunk px-5 py-2 text-[13px] text-ink-soft md:grid ${ROW_COLS}`}>
                <span>사업 · 발주처 (기관 · 과)</span>
                <span>현재 단계</span>
                <span>담당자</span>
                <span>납기</span>
                <span>서류 준비</span>
                <span />
              </div>
              {shown.length ? (
                <ul className="divide-y divide-line">
                  {shown.map((p) => (
                    <ProjectRow key={p.id} p={p} />
                  ))}
                </ul>
              ) : (
                <div className="p-5">
                  <EmptyState>{all.length ? "조건에 맞는 사업이 없습니다." : "아직 사업이 없습니다. Z: 사업 폴더 동기화가 한 번 돌면 채워집니다."}</EmptyState>
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </>
  );
}

export default function ProjectBoardPage({ searchParams }: PageProps<"/sales/projects">) {
  return (
    <Suspense fallback={<Loading />}>
      <Board searchParams={searchParams} />
    </Suspense>
  );
}
