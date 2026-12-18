import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Card, DeptLabel, EmptyState, Loading, PageHeader, StatusBadge } from "../../../../../../components/ui";
import { requireUser } from "../../../../../../lib/auth";
import { today } from "../../../../../../lib/date";
import { childTeams, getTeam } from "../../../../../../lib/org";
import { isAdmin } from "../../../../../../lib/permissions";
import { listProjects } from "../../../../../../lib/repo/projects";
import { listRequests } from "../../../../../../lib/repo/requests";
import { listTargets, listVisits } from "../../../../../../lib/repo/visits";
import { badgeStatus, STATUS_LABEL } from "../../../../../../lib/requests";
import { TAB_OF, TABS } from "../../../../../../lib/sales/rules";
import { byDateDesc, dday, isPending, visitStats } from "../../../../../../lib/sales/visits";

export const metadata: Metadata = { title: "영업본부 대시보드 | 영업본부" };

// /sales/dashboard — 영업본부 전체를 한눈에: 사업 현황판 · 영업기획 영업보고 · 영업본부로 온 요청.
// 읽기만 한다. 숫자를 누르면 원래 화면으로 간다. 방문 담당자 이름·연락처(개인정보)는 보여 주지 않는다.
const DIVISION = "sales";
const SOON_DAYS = 14;

const addDays = (date: string, n: number) => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

function Stat({ label, value, sub, href, alert }: { label: string; value: string; sub: string; href: string; alert?: boolean }) {
  return (
    <Link href={href} className="rounded-2xl border border-line bg-surface p-4 transition-colors hover:bg-sunk">
      <dt className="text-xs font-medium text-ink-soft">{label}</dt>
      <dd className={`mt-1 text-2xl font-bold tabular-nums ${alert ? "text-status-late" : "text-ink"}`}>{value}</dd>
      <dd className="mt-1 text-xs text-ink-muted">{sub}</dd>
    </Link>
  );
}

function Row({ href, left, title, sub }: { href: string; left: React.ReactNode; title: string; sub?: string }) {
  return (
    <li>
      <Link href={href} className="-mx-3 flex items-center gap-3 rounded-lg px-3 py-2 hover:bg-sunk">
        <span className="w-16 shrink-0 text-xs font-semibold tabular-nums text-ink-muted">{left}</span>
        <span className="min-w-0 flex-1 truncate text-sm text-ink">{title}</span>
        {sub && <span className="shrink-0 text-xs text-ink-soft">{sub}</span>}
      </Link>
    </li>
  );
}

async function Dashboard() {
  const [user, day] = await Promise.all([requireUser(), today()]);
  const teams = [DIVISION, ...childTeams(DIVISION).map((t) => t.id)];
  const myTeam = getTeam(user.teamId);
  // 요청 제목은 영업본부 사람과 관리자에게만 보인다 (현황판 숫자는 로그인한 모두가 본다).
  const insider = isAdmin(user) || (!!myTeam && (myTeam.id === DIVISION || myTeam.parentId === DIVISION));

  const [projects, visits, targets, requests] = await Promise.all([
    listProjects(),
    listVisits(),
    listTargets(),
    insider ? listRequests({ kind: "received", teams }, { openOnly: true, limit: 100 }) : Promise.resolve([]),
  ]);

  // 사업
  const run = projects.filter((p) => p.status === "run");
  const lead = projects.filter((p) => p.status === "lead").length;
  const soonEnd = addDays(day, SOON_DAYS);
  const dueSoon = run
    .filter((p) => p.dueDate && p.dueDate <= soonEnd)
    .sort((a, b) => (a.dueDate! < b.dueDate! ? -1 : 1))
    .slice(0, 6);
  const overdueProjects = run.filter((p) => p.dueDate && p.dueDate < day).length;

  // 영업기획
  const vs = visitStats(visits, day);
  const upcoming = visits
    .filter((v) => isPending(v.status) && v.date && v.date >= day && v.date <= soonEnd)
    .sort((a, b) => (a.date! < b.date! ? -1 : 1))
    .slice(0, 6);
  const recent = visits.filter((v) => !isPending(v.status)).sort(byDateDesc).slice(0, 6);
  const stageCount = { 영업중: 0, 계약: 0, 중단: 0 };
  targets.forEach((t) => stageCount[t.stage]++);

  // 요청
  const late = requests.filter((r) => badgeStatus(r.status, r.overdue) === "late").length;
  const perTeam = teams.map((id) => ({ id, n: requests.filter((r) => r.toTeam === id).length }));

  return (
    <>
      <PageHeader
        crumb="영업본부"
        title="영업본부 대시보드"
        description={`영업본부·기술영업팀·영업기획팀·홍보팀의 지금 상황을 한 화면에서 봅니다. 기준일 ${day}.`}
      />
      <div className="grid gap-5">
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="진행 중 사업" value={`${run.length}건`} sub={`영업 중 ${lead} · 납기 지남 ${overdueProjects}`} href="/sales/projects" alert={overdueProjects > 0} />
          <Stat label={`납기 ${SOON_DAYS}일 이내`} value={`${dueSoon.length}건`} sub="진행 중 사업 기준" href="/sales/projects" />
          <Stat
            label="이번 달 영업 방문"
            value={`${vs.doneThisMonth}건`}
            sub={`예정 ${vs.upcoming}${vs.nearest ? ` · 가장 가까운 ${vs.nearest}` : ""}`}
            href="/sales/planning"
          />
          {insider ? (
            <Stat label="열린 요청" value={`${requests.length}건`} sub={`지연·기한 지남 ${late}`} href="/requests" alert={late > 0} />
          ) : (
            <Stat label="영업 기관" value={`${vs.orgs}곳`} sub={`계약 ${stageCount.계약} · 영업중 ${stageCount.영업중}`} href="/sales/planning/report" />
          )}
        </dl>

        <div className="grid gap-5 lg:grid-cols-2">
          <Card title="사업 현황판" aside={<Link href="/sales/projects" className="underline underline-offset-2">전체 보기</Link>}>
            <ul className="mb-4 flex flex-wrap gap-2 text-xs text-ink-muted">
              {TABS.map(([k, label]) => (
                <li key={k} className="rounded-md bg-sunk px-2 py-1">
                  {label} <b className="tabular-nums text-ink">{run.filter((p) => TAB_OF[p.type] === k).length}</b>
                </li>
              ))}
            </ul>
            <h3 className="mb-1 text-xs font-semibold text-ink-soft">납기 가까운 사업</h3>
            {dueSoon.length ? (
              <ul>
                {dueSoon.map((p) => (
                  <Row key={p.id} href={`/sales/projects/${p.id}`} left={dday(p.dueDate!, day)} title={p.name} sub={p.client} />
                ))}
              </ul>
            ) : (
              <EmptyState>{SOON_DAYS}일 안에 납기가 있는 사업이 없습니다.</EmptyState>
            )}
          </Card>

          <Card title="영업 · 영업보고" aside={<Link href="/sales/planning" className="underline underline-offset-2">전체 보기</Link>}>
            <ul className="mb-4 flex flex-wrap gap-2 text-xs text-ink-muted">
              <li className="rounded-md bg-sunk px-2 py-1">
                방문 기관 <b className="tabular-nums text-ink">{vs.orgs}</b>
              </li>
              {(["영업중", "계약", "중단"] as const).map((s) => (
                <li key={s} className="rounded-md bg-sunk px-2 py-1">
                  {s} <b className="tabular-nums text-ink">{stageCount[s]}</b>
                </li>
              ))}
              <li className="rounded-md bg-sunk px-2 py-1">
                후속 조치 <b className="tabular-nums text-ink">{vs.followUps}</b>
              </li>
            </ul>
            <h3 className="mb-1 text-xs font-semibold text-ink-soft">다가오는 방문 ({SOON_DAYS}일)</h3>
            {upcoming.length ? (
              <ul className="mb-4">
                {upcoming.map((v) => (
                  <Row key={v.id} href="/sales/planning/report" left={dday(v.date!, day)} title={`${v.org}${v.dept ? ` ${v.dept}` : ""}`} sub={`${v.region} · ${v.status}`} />
                ))}
              </ul>
            ) : (
              <p className="mb-4 text-sm text-ink-soft">예정된 방문이 없습니다.</p>
            )}
            <h3 className="mb-1 text-xs font-semibold text-ink-soft">최근 방문</h3>
            {recent.length ? (
              <ul>
                {recent.map((v) => (
                  <Row key={v.id} href="/sales/planning/report" left={v.date?.slice(5) ?? "-"} title={`${v.org}${v.dept ? ` ${v.dept}` : ""}`} sub={`${v.region} · ${v.status}`} />
                ))}
              </ul>
            ) : (
              <p className="text-sm text-ink-soft">방문 기록이 없습니다.</p>
            )}
          </Card>
        </div>

        {insider && (
          <Card title="영업본부로 온 열린 요청" aside={<Link href="/requests" className="underline underline-offset-2">요청함</Link>}>
            <ul className="mb-4 flex flex-wrap gap-2">
              {perTeam.map((t) => (
                <li key={t.id} className="flex items-center gap-1.5 text-xs text-ink-muted">
                  <DeptLabel teamId={t.id} /> <b className="tabular-nums text-ink">{t.n}</b>
                </li>
              ))}
            </ul>
            {requests.length ? (
              <ul>
                {requests.slice(0, 8).map((r) => {
                  const b = badgeStatus(r.status, r.overdue);
                  return (
                    <li key={r.id}>
                      <Link href={`/requests#${r.id}`} className="-mx-3 flex items-center gap-3 rounded-lg px-3 py-2 hover:bg-sunk">
                        <span className="w-14 shrink-0 text-xs tabular-nums text-ink-soft">{r.code}</span>
                        {b && <StatusBadge status={b}>{b === "late" ? "지연" : STATUS_LABEL[r.status]}</StatusBadge>}
                        <span className="min-w-0 flex-1 truncate text-sm text-ink">{r.title}</span>
                        {r.toTeam && <DeptLabel teamId={r.toTeam} />}
                        {r.dueDate && <span className="shrink-0 text-xs tabular-nums text-ink-soft">{dday(r.dueDate, day)}</span>}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <EmptyState>열린 요청이 없습니다.</EmptyState>
            )}
          </Card>
        )}

        <Card title="부서 화면">
          <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              { id: "sales-planning", href: "/sales/planning", what: "영업분석 → 영업보고" },
              { id: "sales", href: "/sales", what: "영업팀 현황 · 사업 현황판" },
              { id: "tech-sales", href: "/sales/tech-sales", what: "유지보수 · AS" },
              { id: "pr", href: "/sales/pr", what: "시안 · 이메일" },
            ].map((d) => (
              <li key={d.id}>
                <Link href={d.href} className="flex flex-col gap-2 rounded-xl border border-line p-3 hover:bg-sunk">
                  <DeptLabel teamId={d.id} />
                  <span className="text-xs text-ink-muted">{d.what}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}

export default function SalesDashboardPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Dashboard />
    </Suspense>
  );
}
