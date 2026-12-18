"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { isPending, V_REACT, V_REGIONS, V_STATUSES, type VisitInput, type VisitStatus } from "../../../../../../lib/sales/visits";
import { saveVisitAction, type VisitActionState } from "../actions";

export type FormSeed = Partial<VisitInput> & { id?: string; title: string };

const field = "w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30";
const label = "flex flex-col gap-1 text-[13px] font-semibold text-ink-muted";
const box = "rounded-xl border border-line bg-surface p-4";

function Pills<T extends string>({ name, options, value, onChange, labelOf }: { name: string; options: readonly T[]; value: T; onChange: (v: T) => void; labelOf?: (v: T) => string }) {
  return (
    <div role="radiogroup" className="flex flex-wrap gap-1.5">
      <input type="hidden" name={name} value={value} />
      {options.map((o) => (
        <button
          key={o || "none"}
          type="button"
          role="radio"
          aria-checked={value === o}
          onClick={() => onChange(o)}
          className={`rounded-full border px-3.5 py-1.5 text-sm font-semibold ${value === o ? "border-button bg-button text-button-ink" : "border-line text-ink-muted hover:bg-sunk"}`}
        >
          {labelOf ? labelOf(o) : o}
        </button>
      ))}
    </div>
  );
}

/** 방문 기록·일정 입력. 저장되면 onSaved(상태, 날짜) 후 닫는다. */
export default function VisitForm({ seed, orgs, onClose, onSaved }: { seed: FormSeed; orgs: string[]; onClose: () => void; onSaved: (s: VisitStatus, date: string | null) => void }) {
  const [state, action, busy] = useActionState<VisitActionState, FormData>(saveVisitAction, undefined);
  const [status, setStatus] = useState<VisitStatus>(seed.status ?? "완료");
  const [react, setReact] = useState<string>(seed.react ?? "");
  const dialog = useRef<HTMLDivElement>(null);
  const plan = isPending(status);

  useEffect(() => {
    if (state?.ok && state.status) onSaved(state.status, state.date ?? null);
  }, [state, onSaved]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    dialog.current?.querySelector<HTMLElement>("input[name=org]")?.focus();
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-0 sm:p-6">
      <button type="button" aria-label="닫기" className="absolute inset-0 bg-black/45" onClick={onClose} />
      <div ref={dialog} role="dialog" aria-modal="true" aria-label={seed.title} className="relative flex h-full w-full max-w-2xl flex-col overflow-hidden bg-ground shadow-2xl sm:h-auto sm:max-h-full sm:rounded-2xl">
        <div className="flex items-center gap-3 border-b border-line bg-surface px-5 py-3">
          <h3 className="text-base font-bold text-ink">{seed.title}</h3>
          <button type="button" onClick={onClose} className="ml-auto grid size-9 place-items-center rounded-lg text-ink-soft hover:bg-sunk" aria-label="닫기">
            ✕
          </button>
        </div>
        <form action={action} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
            {seed.id && <input type="hidden" name="id" value={seed.id} />}
            <div className={box}>
              <p className="mb-2 text-sm font-bold text-ink">{plan ? "어디에 가나요" : "어디에 다녀왔나요"}</p>
              <div className="mb-3">
                <Pills name="status" options={V_STATUSES} value={status} onChange={setStatus} />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className={label}>
                  기관명 *
                  <input name="org" required maxLength={200} defaultValue={seed.org} list="v-orgs" className={field} placeholder="예: 평택시청" />
                  <datalist id="v-orgs">
                    {orgs.map((o) => (
                      <option key={o} value={o} />
                    ))}
                  </datalist>
                </label>
                <label className={label}>
                  광역
                  <select name="region" defaultValue={seed.region ?? ""} className={field}>
                    <option value="">선택</option>
                    {V_REGIONS.map((r) => (
                      <option key={r}>{r}</option>
                    ))}
                  </select>
                </label>
                <label className={label}>
                  방문 부서
                  <input name="dept" maxLength={200} defaultValue={seed.dept} className={field} placeholder="예: 도로과 도로조명팀 (4층)" />
                </label>
                <label className={label}>
                  {plan ? "방문 예정일" : "방문일"}
                  <input type="date" name="date" defaultValue={seed.date ?? ""} className={field} />
                </label>
              </div>
            </div>

            <details className={box} open={!!(seed.name || seed.pos || seed.tel || seed.email)}>
              <summary className="cursor-pointer text-sm font-bold text-ink">
                {plan ? "만날 사람" : "만난 사람"} <small className="ml-1 font-normal text-ink-soft">선택</small>
              </summary>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <label className={label}>
                  직책
                  <input name="pos" maxLength={200} defaultValue={seed.pos} className={field} placeholder="예: 주무관" />
                </label>
                <label className={label}>
                  담당자명
                  <input name="name" maxLength={200} defaultValue={seed.name} className={field} />
                </label>
                <label className={label}>
                  연락처
                  <input name="tel" maxLength={200} defaultValue={seed.tel} className={field} placeholder="사무실 번호" />
                </label>
                <label className={label}>
                  이메일
                  <input type="email" name="email" maxLength={200} defaultValue={seed.email} className={field} />
                </label>
              </div>
            </details>

            <div className={box}>
              <p className="mb-2 text-sm font-bold text-ink">{plan ? "준비 메모" : "무슨 이야기를 했나요"}</p>
              {!plan && (
                <div className="mb-3">
                  <p className="mb-1.5 text-[13px] font-semibold text-ink-muted">호응도</p>
                  <Pills name="react" options={["", "○", "△", "×"] as const} value={react as "" | "○" | "△" | "×"} onChange={setReact} labelOf={(o) => (o ? `${o} ${V_REACT[o]}` : "선택 안 함")} />
                </div>
              )}
              {plan && <input type="hidden" name="react" value="" />}
              <div className="grid gap-3">
                <label className={label}>
                  {plan ? "사전조사·준비 메모" : "면담 내용"}
                  <textarea name="memo" rows={4} maxLength={4000} defaultValue={seed.memo} className={field} />
                </label>
                <label className={label}>
                  다음 할 일 <small className="font-normal text-ink-soft">한 줄에 하나</small>
                  <textarea name="next" rows={2} maxLength={4000} defaultValue={seed.next} className={field} placeholder="예: 혁신 인증서 나오면 10월 재방문, 공모사업 조회" />
                </label>
                <label className={label}>
                  비고
                  <textarea name="note" rows={2} maxLength={4000} defaultValue={seed.note} className={field} />
                </label>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 border-t border-line bg-surface px-5 py-3">
            <p role="status" className="mr-auto text-sm text-status-late">
              {state?.error}
            </p>
            <button type="button" onClick={onClose} className="rounded-lg border border-line px-4 py-2 text-sm font-semibold text-ink hover:bg-sunk">
              취소
            </button>
            <button type="submit" disabled={busy} className="rounded-lg bg-button px-5 py-2 text-sm font-bold text-button-ink hover:bg-button-hover disabled:opacity-60">
              {busy ? "저장 중…" : "저장"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
