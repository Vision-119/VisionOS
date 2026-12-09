import Link from "next/link";
import { Suspense } from "react";
import { DeptLabel, dueLabel, Loading, SampleMark, StatusBadge } from "../../../components/ui";
import { requireUser } from "../../../lib/auth";
import { today } from "../../../lib/date";
import { SAMPLE_MAILS, SAMPLE_NOTICES, sampleEvents } from "../../../lib/homeSample";
import { homeDeptIds, sharedViewHref, TEAM_DOT, teamName } from "../../../lib/menu";
import { teamPath } from "../../../lib/org";
import { isAdmin } from "../../../lib/permissions";
import { requestsFor } from "../../../lib/sample";
import { receivedShares } from "../../../lib/sharing";
import { CalendarCard } from "./_components/home/CalendarCard";
import { CommandBar } from "./_components/home/CommandBar";
import { NoticePanel } from "./_components/home/NoticePanel";

// / — 홈. 맨 위 검색창(할 일 찾기 · AI), 아래로 내 요약 · 요청함 · 메일 · 일정 · 공지. 단순하게.

function Panel({ title, href, linkLabel, sample, children }: { title: string; href?: string; linkLabel?: string; sample?: boolean; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-line bg-surface p-5">
      <div className="mb-2 flex items-center gap-2">
        <h2 className="text-base font-bold text-ink">{title}</h2>
        {sample && <SampleMark />}
        {href && (
          <Link href={href} className="ml-auto text-xs text-ink-soft underline-offset-2 hover:text-ink hover:underline">
            {linkLabel ?? "전체 보기"}
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

async function Home() {
  const user = await requireUser();
  const date = await today();
  const depts = homeDeptIds(user);
  const companyWide = !depts.length && isAdmin(user);

  const requests = requestsFor(depts);
  const openRequests = requests.filter((r) => r.status !== "done");
  const events = sampleEvents(date);
  const todayEvents = events.filter((e) => e.date === date).length;
  const unread = SAMPLE_MAILS.filter((m) => m.unread).length;
  const received = companyWide ? [] : receivedShares(user);

  return (
    <div className="mx-auto max-w-300">
      <p className="mb-4 text-center text-[13px] text-ink-soft tabular-nums">
        {date} · 안녕하세요, {user.name} {user.title}님
      </p>
      <CommandBar />

      <div className="mt-8 grid gap-5 lg:grid-cols-[260px_minmax(0,1fr)_360px]">
        {/* ── 왼쪽: 내 요약 ── */}
        <div className="grid content-start gap-5">
          <section className="rounded-2xl border border-line bg-surface p-5 text-center">
            <span aria-hidden className="mx-auto grid size-20 place-items-center rounded-3xl bg-brand-600 text-3xl font-bold text-white">
              {user.name.slice(0, 1)}
            </span>
            <p className="mt-3 text-lg font-bold text-ink">
              VS {user.name} {user.title}
            </p>
            <p className="text-sm text-ink-soft">{teamPath(user.teamId) || "전사"}</p>
            <p className="mt-4 text-3xl font-bold text-brand-600 tabular-nums">{todayEvents}</p>
            <p className="text-sm text-ink-muted">오늘의 일정</p>
            <div className="mt-4 space-y-2 border-t border-line pt-4 text-left text-sm">
              <Count label="받은 요청" value={openRequests.length} href="/requests" />
              <Count label="안 읽은 메일" value={unread} />
              <Count label="결재할 문서" value={0} />
            </div>
          </section>

          {received.length > 0 && (
            <Panel title="공유 받은 화면">
              <ul>
                {received.map((r) => (
                  <li key={`${r.teamId}:${r.screenKey}`}>
                    <Link href={sharedViewHref(r.teamId, r.screenKey)} className="flex items-center gap-2.5 rounded-lg px-1 py-2 text-sm hover:bg-sunk">
                      <span aria-hidden className={`size-2 shrink-0 rounded-full ${TEAM_DOT[r.teamId] ?? "bg-gray-400"}`} />
                      <span className="flex-1 truncate font-medium text-ink">{r.label}</span>
                      <span className="text-xs text-ink-soft">{teamName(r.teamId)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </div>

        {/* ── 가운데: 요청함 · 메일 ── */}
        <div className="grid content-start gap-5">
          <Panel title={companyWide ? "전사 요청함" : "요청함"} href="/requests" linkLabel="요청함 열기" sample>
            {openRequests.length ? (
              <ul className="divide-y divide-line">
                {openRequests.slice(0, 5).map((r) => (
                  <li key={r.code} className="py-3">
                    <p className="truncate text-sm font-semibold text-ink">{r.title}</p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2">
                      <DeptLabel teamId={r.from} />
                      <StatusBadge status={r.status} />
                      <span className={`ml-auto text-xs tabular-nums ${r.dueIn < 0 ? "font-semibold text-status-late dark:text-admin-300" : "text-ink-soft"}`}>
                        {dueLabel(r.dueIn)}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="py-4 text-sm text-ink-soft">받은 요청이 없습니다.</p>
            )}
          </Panel>

          <Panel title="오늘 메일" sample>
            <ul className="divide-y divide-line">
              {SAMPLE_MAILS.map((m) => (
                <li key={m.subject} className="flex items-baseline gap-3 py-2.5 text-sm">
                  <span aria-label={m.unread ? "안 읽음" : undefined} className={`size-1.5 shrink-0 self-center rounded-full ${m.unread ? "bg-brand-500" : "bg-transparent"}`} />
                  <span className={`w-28 shrink-0 truncate ${m.unread ? "font-semibold text-ink" : "text-ink-muted"}`}>{m.from}</span>
                  <span className={`min-w-0 flex-1 truncate ${m.unread ? "text-ink" : "text-ink-soft"}`}>{m.subject}</span>
                  <span className="shrink-0 text-xs text-ink-soft tabular-nums">{m.time}</span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-ink-soft">Microsoft 365 메일 연결 후 실제 메일이 보입니다.</p>
          </Panel>
        </div>

        {/* ── 오른쪽: 일정 · 공지 ── */}
        <div className="grid content-start gap-5">
          <CalendarCard today={date} events={events} />
          <NoticePanel notices={SAMPLE_NOTICES} />
        </div>
      </div>
    </div>
  );
}

function Count({ label, value, href }: { label: string; value: number; href?: string }) {
  const body = (
    <>
      <span className="text-ink-muted">{label}</span>
      <span className="font-semibold text-ink tabular-nums">{value}</span>
    </>
  );
  return href ? (
    <Link href={href} className="flex justify-between rounded px-1 hover:bg-sunk">
      {body}
    </Link>
  ) : (
    <div className="flex justify-between px-1">{body}</div>
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<Loading />}>
      <Home />
    </Suspense>
  );
}
