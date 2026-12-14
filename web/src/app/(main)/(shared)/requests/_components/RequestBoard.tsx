"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { claudeChatUrl, COMPANY_CONTEXT, ContinueInClaude } from "../../../../../components/ContinueInClaude";
import { DeptLabel, dueLabel, EmptyState, primaryButton } from "../../../../../components/ui";
import type { WorkRequest } from "../../../../../lib/repo/requests";
import { teamName } from "../../../../../lib/menu";
import { STATUS_LABEL, type RequestAction } from "../../../../../lib/requests";
import { changeStatusAction, createRequestAction } from "../actions";

export type RequestView = WorkRequest & { dueIn: number | null; actions: RequestAction[] };

const field =
  "w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30";
const smallButton = "inline-flex h-7 items-center rounded-lg px-2.5 text-xs font-semibold transition-colors disabled:opacity-50";

const fmt = (iso: string) => new Date(iso).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });

/* ───────── 새 요청 ───────── */

export function NewRequestForm({ teams, today, startOpen = false }: { teams: { id: string; name: string }[]; today: string; startOpen?: boolean }) {
  const [state, action, pending] = useActionState(createRequestAction, undefined);
  const formRef = useRef<HTMLFormElement>(null);
  const [open, setOpen] = useState(startOpen);
  useEffect(() => {
    if (state?.ok) formRef.current?.reset();
  }, [state]);

  return (
    <details open={open} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)} className="group rounded-2xl border border-line bg-surface">
      <summary className="flex cursor-pointer list-none items-center gap-2 px-5 py-3 font-bold text-ink [&::-webkit-details-marker]:hidden">
        <span aria-hidden className="grid size-6 place-items-center rounded-full bg-button text-sm text-button-ink transition-transform group-open:rotate-45">+</span>
        새 요청 보내기
        <span className="ml-2 text-xs font-normal text-ink-soft">다른 부서에 일을 부탁할 때</span>
      </summary>
      <form ref={formRef} action={action} className="grid gap-3 border-t border-line px-5 pt-4 pb-5 text-sm md:grid-cols-2">
        <label className="grid gap-1">
          <span className="font-medium text-ink-muted">받는 부서</span>
          <select name="toTeam" required defaultValue="" className={field}>
            <option value="" disabled>
              부서를 고르세요
            </option>
            {teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1">
          <span className="font-medium text-ink-muted">제목</span>
          <input name="title" required maxLength={200} placeholder="예: ○○시 보안등 시안 요청" className={field} />
        </label>
        <label className="grid gap-1 md:col-span-2">
          <span className="font-medium text-ink-muted">내용</span>
          <textarea name="body" rows={3} maxLength={4000} placeholder="수량, 일정, 수요기관, 참고 자료 위치 등" className={field} />
        </label>
        <label className="grid gap-1">
          <span className="font-medium text-ink-muted">기한 (선택)</span>
          <input name="dueDate" type="date" min={today} className={field} />
        </label>
        <div className="flex flex-wrap items-center gap-2 self-end md:justify-end">
        {state?.error && (
          <p role="alert" className="mr-auto text-sm font-medium text-status-late">
            {state.error}
          </p>
        )}
        {state?.ok && (
          <p role="status" className="mr-auto text-sm font-medium text-status-done">
            {state.message}
          </p>
        )}
        <button type="submit" disabled={pending} className={primaryButton}>
          {pending ? "보내는 중…" : "요청 보내기"}
        </button>
        <button
          type="button"
          onClick={() => openDraftInClaude(formRef.current, teams)}
          title="지금 쓴 내용을 담아 claude.ai 새 채팅을 엽니다 (내용이 주소에 실려 갑니다). 개인정보·계약 금액·단가는 빼고 쓰세요. 다듬은 뒤 여기에 붙여 넣어 보내세요."
          className="inline-flex h-11 items-center justify-center gap-1 rounded-lg border border-line-strong px-4 text-sm font-semibold text-ink transition-colors hover:bg-sunk"
        >
          <span aria-hidden className="text-[#d97757]">✦</span>
          Claude와 요청 다듬기 ↗
        </button>
        </div>
      </form>
    </details>
  );
}

/** Opens a new Claude chat with the draft (받는 부서·제목·내용·기한) so it can be tidied before sending. */
function openDraftInClaude(form: HTMLFormElement | null, teams: { id: string; name: string }[]) {
  const f = form ? new FormData(form) : null;
  const get = (k: string) => String(f?.get(k) ?? "").trim();
  const to = teams.find((t) => t.id === get("toTeam"))?.name;
  const lines = [
    COMPANY_CONTEXT,
    "",
    "다른 부서에 보낼 업무 요청을 쓰고 있습니다. 받는 쪽이 바로 이해하고 처리할 수 있게 제목(한 줄)과 내용(필요한 것·수량·일정·참고 자료 위치)을 다듬어 주세요. 빠진 정보가 있으면 무엇을 더 적어야 하는지 알려 주세요.",
    "",
    `받는 부서: ${to ?? "(아직 고르지 않음)"}`,
    `제목: ${get("title") || "(아직 없음)"}`,
    `기한: ${get("dueDate") || "(없음)"}`,
    "내용:",
    get("body") || "(아직 없음)",
  ];
  window.open(claudeChatUrl(lines.join("\n")), "_blank", "noopener,noreferrer");
}

/* ───────── 보드 (상태별 칸) ───────── */

const COLUMNS: { key: string; label: string; dot: string; statuses: RequestView["status"][]; hint: string }[] = [
  { key: "requested", label: "요청", dot: "bg-gray-400", statuses: ["requested"], hint: "받는 부서가 아직 접수하지 않은 요청" },
  { key: "accepted", label: "접수", dot: "bg-brand-400", statuses: ["accepted"], hint: "담당자가 정해진 요청" },
  { key: "in_progress", label: "진행", dot: "bg-status-progress", statuses: ["in_progress"], hint: "처리 중인 요청" },
  { key: "delayed", label: "지연", dot: "bg-status-late", statuses: ["delayed"], hint: "늦어지는 요청 (사유 있음)" },
  { key: "closed", label: "완료 · 닫힘", dot: "bg-status-done", statuses: ["done", "cancelled"], hint: "끝났거나 반려·취소된 요청 (최근 순)" },
];
const CLOSED_SHOWN = 20;

export function RequestList({ items, tab }: { items: RequestView[]; tab: "received" | "sent" | "all" }) {
  if (!items.length) {
    return <EmptyState>{tab === "sent" ? "보낸 요청이 없습니다." : "받은 요청이 없습니다."}</EmptyState>;
  }
  return (
    <div className="-mx-1 overflow-x-auto px-1 pb-2">
      <div className="grid min-w-[72rem] grid-cols-5 items-start gap-3">
        {COLUMNS.map((c) => {
          let cards = items.filter((r) => c.statuses.includes(r.status));
          if (c.key === "closed") cards = cards.sort((a, b) => (b.closedAt ?? b.updatedAt).localeCompare(a.closedAt ?? a.updatedAt));
          const shown = c.key === "closed" ? cards.slice(0, CLOSED_SHOWN) : cards;
          const late = cards.filter((r) => r.overdue).length;
          return (
            <section key={c.key} aria-label={`${c.label} ${cards.length}건`} className="flex min-w-0 flex-col rounded-2xl bg-sunk/70 p-2">
              <header className="flex items-center gap-2 px-2 pt-1 pb-2" title={c.hint}>
                <span aria-hidden className={`size-2 rounded-full ${c.dot}`} />
                <h2 className="text-sm font-bold text-ink">{c.label}</h2>
                <span className="text-xs text-ink-soft tabular-nums">{cards.length}</span>
                {late > 0 && <span className="ml-auto text-[11px] font-semibold text-status-late dark:text-admin-300">기한 지남 {late}</span>}
              </header>
              {shown.length ? (
                <ul className="grid gap-2">
                  {shown.map((r) => (
                    <li key={r.id} id={r.id} className="scroll-mt-24">
                      <RequestItem r={r} />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="rounded-xl border border-dashed border-line px-3 py-6 text-center text-xs text-ink-soft">없음</p>
              )}
              {cards.length > shown.length && <p className="px-2 pt-2 text-xs text-ink-soft">최근 {shown.length}건만 표시</p>}
            </section>
          );
        })}
      </div>
    </div>
  );
}

/** What a new Claude chat starts with: the request and what to help with. No names or contacts. */
function claudePrompt(r: RequestView) {
  const lines = [
    COMPANY_CONTEXT,
    "",
    "사내 부서 간 요청을 처리하려고 합니다. 무엇을 준비해야 하는지, 처리 순서, 확인할 점, 필요하면 회신·안내 문안 초안을 정리해 주세요.",
    "",
    `요청: ${r.code} · ${r.title}`,
    `보낸 부서: ${r.fromTeam ? teamName(r.fromTeam) : "소속 없음"} → 받는 부서: ${r.toTeam ? teamName(r.toTeam) : "-"}`,
    `상태: ${STATUS_LABEL[r.status]}${r.dueDate ? ` · 기한 ${r.dueDate}` : ""}`,
  ];
  if (r.body) lines.push("", "내용:", r.body);
  if (r.statusNote) lines.push("", `메모: ${r.statusNote}`);
  return lines.join("\n");
}

function RequestItem({ r }: { r: RequestView }) {
  const [state, action, pending] = useActionState(changeStatusAction.bind(null, r.id), undefined);
  const [noteFor, setNoteFor] = useState<RequestAction | null>(null);
  const closed = r.status === "done" || r.status === "cancelled";
  const late = r.dueIn !== null && r.dueIn < 0 && !closed;

  // A successful change closes the 사유 box. Done while rendering (not in an effect) when a new result arrives.
  const [seen, setSeen] = useState(state);
  if (state !== seen) {
    setSeen(state);
    if (state?.ok) setNoteFor(null);
  }

  return (
    <article className={`rounded-xl border bg-surface p-3 shadow-sm ${late ? "border-status-late/70" : "border-line"} ${closed ? "opacity-80" : ""}`}>
      <div className="flex items-center gap-2 text-[11px] text-ink-soft">
        <span className="font-semibold tabular-nums">{r.code}</span>
        {r.status === "cancelled" && <span className="rounded-full border border-line px-1.5">닫힘</span>}
        {r.status === "done" && <span className="rounded-full bg-status-done px-1.5 text-white">완료</span>}
        {r.dueIn !== null && !closed && (
          <span className={`ml-auto tabular-nums ${late ? "font-semibold text-status-late dark:text-admin-300" : ""}`} title={`기한 ${r.dueDate}`}>
            {dueLabel(r.dueIn)}
          </span>
        )}
      </div>
      <h3 className="mt-1 text-sm leading-snug font-bold break-keep text-ink">{r.title}</h3>
      <div className="mt-1.5 flex flex-wrap items-center gap-1 text-[11px] text-ink-soft">
        {r.fromTeam ? <DeptLabel teamId={r.fromTeam} /> : <span>소속 없음</span>}
        <span aria-hidden>→</span>
        {r.toTeam && <DeptLabel teamId={r.toTeam} />}
      </div>
      <p className="mt-1.5 text-[11px] text-ink-soft">
        {r.requesterName ?? "알 수 없음"} · {fmt(r.createdAt)}
        {r.assigneeName && <span className="block">담당 {r.assigneeName}</span>}
      </p>

      {r.body && (
        <details className="mt-2 text-xs">
          <summary className="cursor-pointer text-ink-muted hover:text-ink">내용 보기</summary>
          <p className="mt-1 leading-relaxed whitespace-pre-wrap text-ink-muted">{r.body}</p>
        </details>
      )}
      {r.statusNote && (
        <p className="mt-2 rounded-lg bg-sunk px-2 py-1.5 text-xs text-ink">
          <span className="font-semibold">{r.status === "delayed" ? "지연 사유" : r.status === "cancelled" ? "닫은 사유" : "메모"}</span> · {r.statusNote}
        </p>
      )}

      <div className="mt-2">
        <ContinueInClaude prompt={claudePrompt(r)} compact />
      </div>

      {r.actions.length > 0 && (
        <form action={action} className="mt-2 border-t border-line pt-2">
          {noteFor ? (
            <div className="grid gap-1.5">
              <label className="grid gap-1 text-xs">
                <span className="font-medium text-ink-muted">{noteFor.label} 사유</span>
                <textarea name="note" rows={2} required maxLength={1000} autoFocus className={field} />
              </label>
              <div className="flex gap-1.5">
                <button type="submit" name="to" value={noteFor.to} disabled={pending} className={`${smallButton} bg-status-late text-white hover:opacity-90`}>
                  {pending ? "저장 중…" : noteFor.label}
                </button>
                <button type="button" onClick={() => setNoteFor(null)} className={`${smallButton} border border-line text-ink-muted hover:bg-sunk`}>
                  그만두기
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {r.actions.map((a) =>
                a.needsNote ? (
                  <button key={a.to} type="button" onClick={() => setNoteFor(a)} className={`${smallButton} border border-line text-status-late hover:bg-sunk dark:text-admin-300`}>
                    {a.label}…
                  </button>
                ) : (
                  <button
                    key={a.to}
                    type="submit"
                    name="to"
                    value={a.to}
                    disabled={pending}
                    className={a.to === "done" ? `${smallButton} bg-status-done text-white hover:opacity-90` : `${smallButton} border border-line-strong text-ink hover:bg-sunk`}
                  >
                    {a.label}
                  </button>
                ),
              )}
            </div>
          )}
          {state?.error && (
            <p role="alert" className="mt-1.5 text-xs font-medium text-status-late">
              {state.error}
            </p>
          )}
        </form>
      )}
    </article>
  );
}
