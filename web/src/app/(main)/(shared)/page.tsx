import Link from "next/link";
import { Suspense } from "react";
import {
  DeptLabel,
  dueLabel,
  Loading,
  SampleMark,
  StatusBadge,
} from "../../../components/ui";
import { requireUser } from "../../../lib/auth";
import { today } from "../../../lib/date";
import {
  addDays,
  SAMPLE_MAILS,
  SAMPLE_NOTICES,
  sampleEvents,
  serverFolderFor,
} from "../../../lib/homeSample";
import { teamName } from "../../../lib/menu";
import { teamPath } from "../../../lib/org";
import { isAdmin } from "../../../lib/permissions";
import { listRequests } from "../../../lib/repo/requests";
import { badgeStatus, daysUntil, receivingTeams } from "../../../lib/requests";
import { CalendarCard } from "./_components/home/CalendarCard";
import { CommandBar } from "./_components/home/CommandBar";
import { NoticePanel } from "./_components/home/NoticePanel";

// / — 홈. 위에서 아래로: 인사 → 큰 검색창·바로 가기 아이콘 → 요약 숫자 4개 → 일정(달력 | 목록) · 요청함 표 | 메일 · 공지.
// 회색 바탕 + 흰 카드, 강조색은 brand 하나. 빨강은 기한 지난 것에만. 공유 받은 화면은 사이드바에 있어 홈에서 뺐다.

const DOW = ["일", "월", "화", "수", "목", "금", "토"];

function Panel({
  title,
  href,
  linkLabel,
  sample,
  flush,
  children,
}: {
  title: string;
  href?: string;
  linkLabel?: string;
  sample?: boolean;
  flush?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-2xl border border-line bg-surface">
      <div className="flex items-center gap-2 px-5 pt-4 pb-3">
        <h2 className="text-[15px] font-bold text-ink">{title}</h2>
        {sample && <SampleMark />}
        {href && (
          <Link
            href={href}
            className="ml-auto text-xs font-medium text-ink-soft hover:text-ink"
          >
            {linkLabel ?? "전체 보기"} →
          </Link>
        )}
      </div>
      <div className={flush ? "" : "px-5 pb-4"}>{children}</div>
    </section>
  );
}

function Stat({
  label,
  value,
  unit,
  note,
  late,
  href,
  sample,
}: {
  label: string;
  value: number;
  unit: string;
  note: string;
  late?: boolean;
  href?: string;
  sample?: boolean;
}) {
  const body = (
    <>
      <p className="flex items-center gap-1.5 text-[13px] font-medium text-ink-muted">
        {label}
        {sample && <SampleMark />}
      </p>
      <p className="mt-2 text-[28px] leading-none font-bold text-ink tabular-nums">
        {value}
        <span className="ml-1 text-sm font-medium text-ink-soft">{unit}</span>
      </p>
      <p
        className={`mt-2.5 flex items-center gap-1.5 text-xs ${late ? "font-semibold text-status-late dark:text-admin-300" : "text-ink-soft"}`}
      >
        {late && (
          <span
            aria-hidden
            className="size-1.5 rounded-full bg-status-late dark:bg-admin-300"
          />
        )}
        {note}
      </p>
    </>
  );
  const box = "block rounded-2xl border border-line bg-surface px-5 py-4";
  return href ? (
    <Link
      href={href}
      className={`${box} transition-colors hover:border-brand-500`}
    >
      {body}
    </Link>
  ) : (
    <div className={box}>{body}</div>
  );
}

async function Home() {
  const user = await requireUser();
  const date = await today();
  const depts = receivingTeams(user);
  const companyWide = !depts.length && isAdmin(user);

  // 받은 요청 중 열린 것 (관리자이고 소속이 없으면 전사). DB 가 안 되면 홈은 빈 목록으로 그린다.
  const received = await listRequests(companyWide ? { kind: "all" } : { kind: "received", teams: depts }, { openOnly: true, limit: 50 }).catch((e) => {
    console.error("[home] requests failed", (e as Error)?.message);
    return [];
  });
  const openRequests = received.map((r) => ({
    id: r.id,
    code: r.code,
    title: r.title,
    from: r.fromTeam,
    status: badgeStatus(r.status, r.overdue) ?? "request",
    dueIn: daysUntil(r.dueDate, date),
  }));
  const lateRequests = openRequests.filter((r) => r.status === "late").length;
  const events = sampleEvents(date);
  const todayEvents = events.filter((e) => e.date === date).length;
  const weekEnd = addDays(date, 7);
  const weekEvents = events.filter(
    (e) => e.date > date && e.date <= weekEnd,
  ).length;
  const unread = SAMPLE_MAILS.filter((m) => m.unread).length;
  const dow = DOW[new Date(`${date}T00:00:00Z`).getUTCDay()];

  return (
    <div className="mx-auto max-w-300">
      {/* ── 위: 인사 · 큰 검색창 · 바로 가기 (사용자가 고른 모양 그대로) ── */}
      <h1 className="sr-only">홈</h1>
      <p className="mb-4 text-center text-[13px] text-ink-soft tabular-nums">
        {date} ({dow}) · 안녕하세요, {user.name} {user.title}님 ·{" "}
        {teamPath(user.teamId) || "전사"}
      </p>
      <CommandBar serverFolder={serverFolderFor(user.teamId)} />

      {/* ── 요약 숫자 ── */}
      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label={companyWide ? "전사 요청" : "받은 요청"}
          value={openRequests.length}
          unit="건"
          note={
            lateRequests ? `${lateRequests}건 기한 지남` : "기한 지난 요청 없음"
          }
          late={lateRequests > 0}
          href="/requests"
        />
        <Stat
          label="오늘 일정"
          value={todayEvents}
          unit="건"
          note={`다가오는 7일 ${weekEvents}건`}
          href="/schedule"
          sample
        />
        <Stat
          label="안 읽은 메일"
          value={unread}
          unit="통"
          note="Microsoft 365 연결 전"
          sample
        />
        <Stat
          label="결재할 문서"
          value={0}
          unit="건"
          note="전자결재 연결 준비 중"
        />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
        {/* ── 왼쪽: 일정 · 요청함 ── */}
        <div className="grid min-w-0 grid-cols-1 content-start gap-5">
          <CalendarCard today={date} events={events} />

          <Panel
            title={companyWide ? "전사 요청함" : "요청함"}
            href="/requests"
            linkLabel="요청함 열기"
            flush
          >
            {openRequests.length ? (
              <div className="overflow-x-auto">
                <table className="w-full table-fixed border-collapse text-left text-sm">
                  <colgroup>
                    <col />
                    <col className="hidden w-36 sm:table-column" />
                    <col className="w-20" />
                    <col className="w-24" />
                  </colgroup>
                  <thead className="bg-sunk text-xs text-ink-muted">
                    <tr>
                      <th scope="col" className="px-5 py-2 font-semibold">
                        요청
                      </th>
                      <th
                        scope="col"
                        className="hidden px-3 py-2 font-semibold sm:table-cell"
                      >
                        보낸 곳
                      </th>
                      <th scope="col" className="px-3 py-2 font-semibold">
                        상태
                      </th>
                      <th
                        scope="col"
                        className="px-5 py-2 text-right font-semibold"
                      >
                        기한
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {openRequests.slice(0, 6).map((r) => (
                      <tr key={r.id} className="hover:bg-sunk/60">
                        <td className="px-5 py-3">
                          <Link
                            href={`/requests${companyWide ? "?tab=all" : ""}#${r.id}`}
                            className="block truncate font-medium text-ink hover:underline"
                          >
                            {r.title}
                          </Link>
                          <span className="text-xs text-ink-soft tabular-nums">
                            {r.code}
                            <span className="sm:hidden">
                              {" "}
                              · {r.from ? teamName(r.from) : "소속 없음"}
                            </span>
                          </span>
                        </td>
                        <td className="hidden px-3 py-3 whitespace-nowrap sm:table-cell">
                          {r.from ? <DeptLabel teamId={r.from} /> : <span className="text-xs text-ink-soft">소속 없음</span>}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap">
                          <StatusBadge status={r.status} />
                        </td>
                        <td
                          className={`px-5 py-3 text-right text-xs whitespace-nowrap tabular-nums ${r.dueIn !== null && r.dueIn < 0 ? "font-semibold text-status-late dark:text-admin-300" : "text-ink-soft"}`}
                        >
                          {r.dueIn === null ? "—" : dueLabel(r.dueIn)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="px-5 pb-5 text-sm text-ink-soft">
                받은 요청이 없습니다.
              </p>
            )}
          </Panel>
        </div>

        {/* ── 오른쪽: 메일 · 공지 ── */}
        <div className="grid min-w-0 grid-cols-1 content-start gap-5">
          <Panel title="오늘 메일" sample>
            <ul className="divide-y divide-line">
              {SAMPLE_MAILS.map((m) => (
                <li
                  key={m.subject}
                  className="flex items-baseline gap-3 py-2.5 text-sm"
                >
                  <span
                    aria-label={m.unread ? "안 읽음" : undefined}
                    className={`size-1.5 shrink-0 self-center rounded-full ${m.unread ? "bg-brand-500" : "bg-transparent"}`}
                  />
                  <span
                    className={`w-28 shrink-0 truncate ${m.unread ? "font-semibold text-ink" : "text-ink-muted"}`}
                  >
                    {m.from}
                  </span>
                  <span
                    className={`min-w-0 flex-1 truncate ${m.unread ? "text-ink" : "text-ink-soft"}`}
                  >
                    {m.subject}
                  </span>
                  <span className="shrink-0 text-xs text-ink-soft tabular-nums">
                    {m.time}
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-ink-soft">
              Microsoft 365 메일 연결 후 실제 메일이 보입니다.
            </p>
          </Panel>

          <NoticePanel notices={SAMPLE_NOTICES} />
        </div>
      </div>
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<Loading />}>
      <Home />
    </Suspense>
  );
}
