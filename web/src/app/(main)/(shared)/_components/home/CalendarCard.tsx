import Link from "next/link";
import { Icon } from "../../../../../components/shell/Icon";
import { SampleMark } from "../../../../../components/ui";
import { addDays, type HomeEvent } from "../../../../../lib/homeSample";

// 홈 달력: 이번 달 칸 + 일정 있는 날 점 + 오늘 일정 + 다가오는 7일. 서버에서 그린다 (오늘 날짜는 서울 기준).

const DOW = ["일", "월", "화", "수", "목", "금", "토"];

function monthCells(todayYmd: string) {
  const [y, m] = todayYmd.split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const start = addDays(first.toISOString().slice(0, 10), -first.getUTCDay());
  // 항상 6줄(42칸)이면 높이가 달마다 바뀌지 않는다. 마지막 줄이 통째로 다음 달이면 5줄.
  const cells = Array.from({ length: 42 }, (_, i) => addDays(start, i));
  const prefix = `${y}-${String(m).padStart(2, "0")}`;
  return cells.slice(35).every((d) => !d.startsWith(prefix))
    ? cells.slice(0, 35)
    : cells;
}

function dayClass(ymd: string, inMonth: boolean, isToday: boolean) {
  if (isToday) return "bg-brand-600 font-bold text-white shadow-sm";
  const dow = new Date(`${ymd}T00:00:00Z`).getUTCDay();
  const tone =
    dow === 0
      ? "text-status-late"
      : dow === 6
        ? "text-brand-700 dark:text-brand-300"
        : "text-ink";
  return `${tone} ${inMonth ? "" : "opacity-40"} hover:bg-sunk`;
}

export function CalendarCard({
  today,
  events,
}: {
  today: string;
  events: HomeEvent[];
}) {
  const [y, m] = today.split("-").map(Number);
  const prefix = today.slice(0, 7);
  const hasEvent = new Set(events.map((e) => e.date));
  const todays = events.filter((e) => e.date === today);
  const weekEnd = addDays(today, 7);
  const upcoming = events
    .filter((e) => e.date > today && e.date <= weekEnd)
    .sort((a, b) => a.date.localeCompare(b.date));

  return (
    <section className="rounded-2xl border border-line bg-surface p-5">
      <div className="mb-3 flex items-center gap-2">
        <h2 className="text-[15px] font-bold text-ink">일정</h2>
        <SampleMark />
        <Link
          href="/schedule"
          className="ml-auto text-sm font-medium text-ink-muted tabular-nums hover:text-ink"
        >
          {y}년 {m}월
        </Link>
      </div>

      {/* 넓으면 달력 | 목록 나란히, 좁으면 위아래 */}
      <div className="grid gap-x-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div>
          <div className="grid grid-cols-7 text-center text-xs text-ink-soft">
            {DOW.map((d) => (
              <span key={d} className="py-1">
                {d}
              </span>
            ))}
          </div>
          <ol className="grid grid-cols-7 gap-y-0.5 text-center text-sm tabular-nums">
            {monthCells(today).map((d) => {
              const isToday = d === today;
              return (
                <li key={d} className="flex justify-center">
                  <span
                    aria-current={isToday ? "date" : undefined}
                    className={`relative grid size-9 place-items-center rounded-lg ${dayClass(d, d.startsWith(prefix), isToday)}`}
                  >
                    {Number(d.slice(8))}
                    {hasEvent.has(d) && (
                      <span
                        aria-hidden
                        className={`absolute bottom-1 size-1 rounded-full ${isToday ? "bg-white" : "bg-brand-500"}`}
                      />
                    )}
                  </span>
                </li>
              );
            })}
          </ol>
        </div>

        <div className="mt-4 border-t border-line pt-3 md:mt-0 md:border-t-0 md:border-l md:pt-0 md:pl-6">
          <p className="mb-1.5 text-xs font-semibold text-ink-muted">
            오늘 · 일정 {todays.length}건
          </p>
          {todays.length ? (
            <ul className="divide-y divide-line">
              {todays.map((e) => (
                <EventRow key={e.title} when={e.time ?? "종일"} e={e} />
              ))}
            </ul>
          ) : (
            <p className="py-2 text-sm text-ink-soft">
              오늘은 일정이 없습니다.
            </p>
          )}

          <p className="mt-3 mb-1.5 text-xs font-semibold text-ink-muted">
            다가오는 7일
          </p>
          {upcoming.length ? (
            <ul className="divide-y divide-line">
              {upcoming.map((e) => (
                <EventRow
                  key={e.date + e.title}
                  when={`${Number(e.date.slice(5, 7))}/${Number(e.date.slice(8))} ${e.time ?? "종일"}`}
                  e={e}
                />
              ))}
            </ul>
          ) : (
            <p className="py-2 text-sm text-ink-soft">
              다가오는 일정이 없습니다.
            </p>
          )}
        </div>
      </div>

      <Link
        href="/schedule"
        className="mt-3 inline-flex items-center gap-1 text-xs text-ink-soft hover:text-ink"
      >
        <Icon name="calendar" className="size-3.5" />
        일정 전체 보기
      </Link>
    </section>
  );
}

function EventRow({ when, e }: { when: string; e: HomeEvent }) {
  return (
    <li className="flex items-baseline gap-3 py-2 text-sm">
      <span className="w-20 shrink-0 text-xs text-ink-soft tabular-nums">
        {when}
      </span>
      <span className="min-w-0 flex-1 truncate font-medium text-ink">
        {e.title}
      </span>
      <span className="flex shrink-0 items-center gap-1 text-xs text-ink-soft">
        <span aria-hidden className="size-1.5 rounded-full bg-brand-500" />
        {e.tag}
      </span>
    </li>
  );
}
