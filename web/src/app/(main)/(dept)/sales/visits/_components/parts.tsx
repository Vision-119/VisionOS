"use client";

import { useState } from "react";
import { dday, isPending, nextItems, V_REACT, type OrgGroup, type TargetStage, type Visit, type VisitStatus } from "../../../../../../lib/sales/visits";

/* ───────── badges ───────── */

export const STATUS_STYLE: Record<VisitStatus, { chip: string; bar: string; event: string }> = {
  완료: { chip: "bg-brand-500/15 text-brand-700 dark:text-brand-300", bar: "border-l-brand-500", event: "bg-brand-500/15 text-brand-700 dark:text-brand-300" },
  못만남: { chip: "bg-sunk text-ink-soft", bar: "border-l-line-strong", event: "bg-sunk text-ink-soft" },
  계획: { chip: "bg-status-progress-bg text-status-progress dark:bg-amber-400/15 dark:text-amber-300", bar: "border-l-amber-500", event: "bg-status-progress-bg text-status-progress dark:bg-amber-400/15 dark:text-amber-300" },
  확정: { chip: "bg-status-done/15 text-status-done dark:text-emerald-300", bar: "border-l-status-done", event: "bg-status-done/15 text-status-done dark:text-emerald-300" },
};

const REACT_STYLE: Record<string, string> = {
  "○": "bg-status-done/15 text-status-done dark:text-emerald-300",
  "△": "bg-status-progress-bg text-status-progress dark:bg-amber-400/15 dark:text-amber-300",
  "×": "bg-status-late/10 text-status-late dark:text-red-300",
  "-": "bg-sunk text-ink-soft",
};

export const STAGE_STYLE: Record<TargetStage, string> = {
  영업중: "bg-brand-500/15 text-brand-700 dark:text-brand-300",
  계약: "bg-status-done text-white",
  중단: "bg-sunk text-ink-soft",
};

export function StatusChip({ status }: { status: VisitStatus }) {
  return <span className={`rounded-full px-2 py-0.5 text-[11.5px] font-bold ${STATUS_STYLE[status].chip}`}>{status}</span>;
}

export function ReactChip({ react }: { react: Visit["react"] }) {
  if (!react) return null;
  return (
    <span title={`호응도 ${V_REACT[react]}`} className={`rounded px-1.5 py-0.5 text-[11.5px] font-semibold ${REACT_STYLE[react]}`}>
      {react} {V_REACT[react]}
    </span>
  );
}

const small = "rounded-md border border-line px-2.5 py-1 text-xs font-medium text-ink-muted hover:bg-sunk hover:text-ink disabled:opacity-50";
const strong = "rounded-md bg-button px-2.5 py-1 text-xs font-semibold text-button-ink hover:bg-button-hover disabled:opacity-50";

export type CardActions = {
  canWrite: boolean;
  me: string; // 내 메일 (지우기 권한)
  admin: boolean;
  onEdit: (v: Visit) => void;
  onComplete: (v: Visit) => void; // 계획·확정 → 방문 완료로 기록
  onConfirm: (v: Visit) => void; // 계획 → 확정
  onAddNext: (v: Visit) => void; // 같은 기관 새 방문
  onDelete: (v: Visit) => Promise<void>;
};

/* ───────── one visit ───────── */

export function VisitCard({ v, today, act, compact = false }: { v: Visit; today: string; act: CardActions; compact?: boolean }) {
  const [arm, setArm] = useState(false);
  const pending = isPending(v.status);
  const items = nextItems(v.next);
  const mine = act.admin || (!!v.createdByEmail && v.createdByEmail === act.me);

  async function del() {
    if (!arm) {
      setArm(true);
      setTimeout(() => setArm(false), 4000);
      return;
    }
    await act.onDelete(v);
  }

  return (
    <article className={`rounded-xl border border-l-4 border-line bg-surface px-4 py-3 ${STATUS_STYLE[v.status].bar}`}>
      <div className="flex flex-wrap items-center gap-2">
        <h4 className="text-[15.5px] font-semibold text-ink">{v.org}</h4>
        <StatusChip status={v.status} />
        <ReactChip react={v.react} />
        {v.region && <span className="text-xs text-ink-soft">{v.region}</span>}
        <span className="ml-auto text-xs text-ink-soft tabular-nums">
          {v.date ?? "날짜 미정"}
          {pending && v.date && <b className="ml-1.5 text-status-progress dark:text-amber-300">{dday(v.date, today)}</b>}
        </span>
      </div>

      {(v.dept || v.name || v.pos || v.tel || v.email) && (
        <p className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[13px] text-ink-muted">
          {v.dept && <span>{v.dept}</span>}
          {(v.pos || v.name) && <span className="font-medium text-ink">{[v.pos, v.name].filter(Boolean).join(" ")}</span>}
          {v.tel && <span className="tabular-nums">☎ {v.tel}</span>}
          {v.email && (
            <a href={`mailto:${v.email}`} className="text-accent hover:underline">
              {v.email}
            </a>
          )}
        </p>
      )}

      {items.length > 0 && (
        <div className="mt-2 rounded-lg border-l-4 border-amber-500 bg-status-progress-bg px-3 py-2 dark:bg-amber-400/10">
          <p className="text-xs font-bold text-status-progress dark:text-amber-300">다음 할 일</p>
          <ul className="mt-0.5 space-y-0.5 text-sm font-medium text-ink">
            {items.map((t, i) => (
              <li key={i}>☐ {t}</li>
            ))}
          </ul>
        </div>
      )}

      {!compact && v.memo && (
        <div className="mt-2">
          <p className="text-xs font-bold text-ink-soft">{pending ? "사전조사·준비 메모" : "면담 내용"}</p>
          <p className="mt-0.5 text-sm leading-relaxed whitespace-pre-line text-ink">{v.memo}</p>
        </div>
      )}
      {!compact && v.note && <p className="mt-2 text-[13px] whitespace-pre-line text-ink-soft">{v.note}</p>}

      <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs text-ink-soft">
        <span>
          {v.createdBy ? `작성 ${v.createdBy}` : v.source !== "web" ? "엑셀에서 가져옴" : ""}
          {v.updatedBy && v.updatedBy !== v.createdBy ? ` · 수정 ${v.updatedBy}` : ""}
        </span>
        {act.canWrite && (
          <span className="ml-auto flex flex-wrap gap-1.5">
            {v.status === "계획" && (
              <button type="button" className={small} onClick={() => act.onConfirm(v)}>
                확정
              </button>
            )}
            {pending ? (
              <button type="button" className={strong} onClick={() => act.onComplete(v)}>
                방문 완료로 기록
              </button>
            ) : (
              <button type="button" className={strong} onClick={() => act.onAddNext(v)} title="이 기관에 다시 갔거나 갈 예정이면 새 기록으로 더합니다">
                + 이 기관 방문 추가
              </button>
            )}
            {(pending || mine) && (
              <button type="button" className={small} onClick={() => act.onEdit(v)} title="잘못 적은 내용 고치기">
                수정
              </button>
            )}
            {mine && (
              <button
                type="button"
                onClick={del}
                className={arm ? "rounded-md bg-status-late px-2.5 py-1 text-xs font-bold text-white" : small}
                title="잘못 만든 기록만 지우세요. 새 방문은 지우지 말고 더합니다."
              >
                {arm ? "정말 삭제" : "삭제"}
              </button>
            )}
          </span>
        )}
      </div>
    </article>
  );
}

/* ───────── calendar ───────── */

const WD = "일월화수목금토";

export function VisitCalendar({
  visits,
  month,
  setMonth,
  today,
  day,
  setDay,
}: {
  visits: Visit[];
  month: string; // YYYY-MM
  setMonth: (m: string) => void;
  today: string;
  day: string | null;
  setDay: (d: string | null) => void;
}) {
  const [y, m] = month.split("-").map(Number);
  const first = new Date(y, m - 1, 1);
  const start = new Date(first);
  start.setDate(1 - first.getDay());
  const cells = Array.from({ length: 42 }, (_, i) => {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    return d;
  });
  const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const byDay = new Map<string, Visit[]>();
  visits.forEach((v) => v.date && byDay.set(v.date, [...(byDay.get(v.date) ?? []), v]));
  const shift = (n: number) => {
    const d = new Date(y, m - 1 + n, 1);
    setMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  };
  const inMonth = visits.filter((v) => v.date?.startsWith(month)).length;
  const navBtn = "grid size-8 place-items-center rounded-lg border border-line text-ink-muted hover:bg-sunk";

  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-surface">
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
        <button type="button" className={navBtn} onClick={() => shift(-1)} aria-label="이전 달">
          ‹
        </button>
        <b className="min-w-24 text-center text-base text-ink">
          {y}년 {m}월
        </b>
        <button type="button" className={navBtn} onClick={() => shift(1)} aria-label="다음 달">
          ›
        </button>
        <button type="button" className="rounded-lg border border-line px-2.5 py-1 text-xs text-ink-muted hover:bg-sunk" onClick={() => (setMonth(today.slice(0, 7)), setDay(null))}>
          오늘
        </button>
        <span className="ml-auto text-xs text-ink-soft">이번 달 {inMonth}건</span>
      </div>
      <div className="grid grid-cols-7">
        {[...WD].map((w, i) => (
          <div key={w} className={`border-b border-line py-1.5 text-center text-xs font-semibold ${i === 0 ? "text-status-late" : i === 6 ? "text-status-accepted" : "text-ink-soft"}`}>
            {w}
          </div>
        ))}
        {cells.map((d, i) => {
          const k = key(d);
          const ev = byDay.get(k) ?? [];
          const out = d.getMonth() !== m - 1;
          const on = day === k;
          return (
            <button
              type="button"
              key={k}
              onClick={() => setDay(on ? null : k)}
              className={`flex min-h-22 min-w-0 flex-col gap-0.5 border-b border-line p-1.5 text-left ${i % 7 !== 6 ? "border-r" : ""} ${out ? "bg-sunk/60" : ""} ${on ? "bg-brand-500/10 ring-2 ring-brand-500 ring-inset" : "hover:bg-sunk"}`}
            >
              <span
                className={`self-start text-xs font-semibold ${k === today ? "rounded-full bg-button px-1.5 text-button-ink" : i % 7 === 0 ? "text-status-late" : i % 7 === 6 ? "text-status-accepted" : "text-ink"}`}
              >
                {d.getDate()}
              </span>
              {ev.slice(0, 3).map((v) => (
                <span key={v.id} className={`hidden truncate rounded px-1 text-[11px] leading-snug sm:block ${STATUS_STYLE[v.status].event}`}>
                  <b>{v.region}</b> {v.org}
                </span>
              ))}
              {ev.length > 3 && <span className="hidden pl-1 text-[11px] text-ink-soft sm:block">+{ev.length - 3}</span>}
              {ev.length > 0 && <span className="mt-auto self-center rounded-full bg-brand-500 px-1.5 text-[11px] font-bold text-white sm:hidden">{ev.length}</span>}
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap gap-3 border-t border-line px-4 py-2 text-xs text-ink-soft">
        {(["완료", "못만남", "확정", "계획"] as VisitStatus[]).map((s) => (
          <span key={s} className={`rounded px-1.5 ${STATUS_STYLE[s].event}`}>
            {s}
          </span>
        ))}
      </div>
    </div>
  );
}

/* ───────── by organisation ───────── */

export function OrgList({
  groups,
  today,
  act,
  onStage,
}: {
  groups: OrgGroup[];
  today: string;
  act: CardActions;
  onStage: (g: OrgGroup, stage: TargetStage) => void;
}) {
  if (!groups.length) return <p className="py-10 text-center text-sm text-ink-soft">조건에 맞는 기관이 없습니다.</p>;
  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-surface">
      <div className="hidden grid-cols-[minmax(0,2fr)_70px_110px_minmax(0,2fr)] gap-3 border-b border-line bg-sunk px-4 py-2 text-xs font-bold text-ink-soft md:grid">
        <span className="pl-5">기관 · 영업 단계</span>
        <span>방문</span>
        <span>마지막 방문</span>
        <span>다음 할 일 / 다음 일정</span>
      </div>
      {groups.map((g) => (
        <details key={g.id} className="group border-b border-line last:border-b-0">
          <summary className="grid cursor-pointer list-none grid-cols-1 gap-1 px-4 py-3 text-sm hover:bg-sunk md:grid-cols-[minmax(0,2fr)_70px_110px_minmax(0,2fr)] md:items-center md:gap-3 [&::-webkit-details-marker]:hidden">
            <span className="flex min-w-0 flex-wrap items-center gap-2">
              <span aria-hidden className="text-xs text-ink-soft transition-transform group-open:rotate-90">
                ▸
              </span>
              <b className={`text-ink ${g.stage === "계약" ? "line-through decoration-1 opacity-70" : ""}`}>{g.org}</b>
              <small className="text-ink-soft">{g.region || "기타"}</small>
              <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${STAGE_STYLE[g.stage]}`}>
                {g.stage === "영업중" ? "영업 중" : g.stage}
                {g.stageDate && g.stage !== "영업중" ? ` ${g.stageDate}` : ""}
              </span>
            </span>
            <span className="text-ink-muted">
              {g.done}회{g.visits.length > g.done ? ` · 예정 ${g.visits.length - g.done}` : ""}
            </span>
            <span className="text-ink-muted tabular-nums">{g.lastDone ?? "-"}</span>
            <span className="truncate text-ink-muted">
              {g.pendingNext ? (
                <>
                  <b className="text-status-progress dark:text-amber-300">
                    {g.pendingNext.status} {g.pendingNext.date ? dday(g.pendingNext.date, today) : "날짜 미정"}
                  </b>{" "}
                </>
              ) : null}
              {g.openNext.split(/\r?\n/)[0]}
            </span>
          </summary>
          <div className="space-y-3 bg-ground px-4 py-4 md:pl-9">
            {act.canWrite && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-semibold text-ink-soft">영업 단계</span>
                {(["영업중", "계약", "중단"] as TargetStage[]).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => s !== g.stage && onStage(g, s)}
                    className={`rounded-full border px-2.5 py-1 font-semibold ${g.stage === s ? `${STAGE_STYLE[s]} border-transparent` : "border-line text-ink-muted hover:bg-sunk"}`}
                  >
                    {s === "영업중" ? "영업 중" : s === "계약" ? "계약 완료" : "중단"}
                  </button>
                ))}
                {g.stage === "영업중" && (
                  <button type="button" className="ml-auto rounded-md bg-button px-3 py-1 font-semibold text-button-ink hover:bg-button-hover" onClick={() => act.onAddNext(g.visits[0])}>
                    + 이 기관 방문 추가
                  </button>
                )}
              </div>
            )}
            {/* 방문 이력: 지우지 않고 쌓인 기록을 시간 순으로 */}
            <ol className="relative space-y-3 border-l-2 border-line pl-4">
              {g.visits.map((v) => (
                <li key={v.id} className="relative">
                  <span aria-hidden className={`absolute top-4 -left-[23px] size-3 rounded-full border-2 border-ground ${isPending(v.status) ? "bg-amber-500" : v.status === "못만남" ? "bg-line-strong" : "bg-brand-500"}`} />
                  <VisitCard v={v} today={today} act={act} compact />
                </li>
              ))}
            </ol>
          </div>
        </details>
      ))}
    </div>
  );
}
