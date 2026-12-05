import Link from "next/link";
import { TEAM_DOT, teamName } from "../lib/menu";

// Page building blocks in the VISION OS style (breadcrumb · big title · action · white cards).
// Colours come from the theme tokens in app/globals.css (컬러 시스템 v1).

export function PageHeader({
  crumb,
  title,
  description,
  action,
  backHref,
  backLabel,
}: {
  crumb?: string;
  title: string;
  description?: React.ReactNode;
  action?: React.ReactNode;
  backHref?: string;
  backLabel?: string;
}) {
  return (
    <div className="mb-6">
      {(crumb || backHref) && (
        <div className="mb-2 flex items-center justify-between gap-4 text-xs text-ink-soft">
          <span>{crumb}</span>
          {backHref && (
            <Link href={backHref} className="font-medium text-ink-muted underline underline-offset-2 hover:text-ink">
              {backLabel ?? "돌아가기"}
            </Link>
          )}
        </div>
      )}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-[26px] font-bold tracking-tight text-ink">{title}</h1>
          {description && <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-ink-muted">{description}</p>}
        </div>
        {action}
      </div>
    </div>
  );
}

export function Card({ title, aside, children, className = "" }: { title?: React.ReactNode; aside?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={`rounded-2xl border border-line bg-surface p-5 ${className}`}>
      {(title || aside) && (
        <div className="mb-4 flex items-center justify-between gap-3">
          {title && <h2 className="font-bold text-ink">{title}</h2>}
          {aside && <div className="text-xs text-ink-soft">{aside}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

/** brand-ink 버튼 (다크 모드는 brand-300 + 진한 글자). */
export const primaryButton =
  "inline-flex h-11 items-center justify-center rounded-lg bg-button px-5 text-sm font-bold text-button-ink transition-colors hover:bg-button-hover disabled:cursor-not-allowed disabled:bg-gray-300 disabled:text-white";

export const secondaryButton =
  "inline-flex h-10 items-center justify-center rounded-lg border border-line-strong bg-surface px-4 text-sm font-semibold text-ink transition-colors hover:bg-sunk";

/** Neutral tag. For departments use <DeptLabel>, for work status use <StatusBadge>. */
export function Pill({ children }: { children: React.ReactNode }) {
  return <span className="inline-flex items-center rounded-md bg-sunk px-2 py-0.5 text-xs font-medium whitespace-nowrap text-ink-muted">{children}</span>;
}

/** 부서 라벨: 밝은 부서색 바탕 + 진한 글자 (다크 모드에서도 같은 글자색). */
export function DeptLabel({ teamId }: { teamId: string }) {
  return (
    <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold whitespace-nowrap text-gray-900 ${TEAM_DOT[teamId] ?? "bg-dept-executive"}`}>
      {teamName(teamId)}
    </span>
  );
}

export type Status = "request" | "accepted" | "progress" | "done" | "late";

const STATUS: Record<Status, { label: string; className: string }> = {
  request: { label: "요청", className: "border border-dashed border-status-request text-status-request dark:border-gray-300 dark:text-gray-300" },
  accepted: { label: "접수", className: "border border-status-accepted text-status-accepted dark:border-brand-300 dark:text-brand-300" },
  progress: { label: "진행", className: "border border-status-progress bg-status-progress-bg text-status-progress" },
  done: { label: "완료", className: "bg-status-done text-white" },
  late: { label: "지연", className: "bg-status-late text-white" },
};

/** 상태 배지: 모양으로도 구분 (점선 · 실선 · 연한 채움 · 채움). 부서 색과 섞지 않음. */
export function StatusBadge({ status, children }: { status: Status; children?: React.ReactNode }) {
  const s = STATUS[status];
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${s.className}`}>{children ?? s.label}</span>;
}

/** "준비 중" marker for screens not built yet (neutral, not a work status). */
export function PlannedBadge() {
  return <span className="inline-flex items-center rounded-full border border-dashed border-line-strong px-2.5 py-0.5 text-xs font-medium text-ink-soft">준비 중</span>;
}

/**
 * 단계 램프: one dot per stage. Done = brand-300, now = brand-500 with a halo (지연이면 빨강),
 * not yet = gray. The current stage's name sits after the dots.
 */
export function StageLamp({ stage, stages, late = false, done = false }: { stage: number; stages: readonly string[]; late?: boolean; done?: boolean }) {
  if (done) {
    return (
      <div role="img" aria-label={`${stages.length}단계 모두 완료`} className="flex items-center gap-3">
        <span aria-hidden className="flex items-center gap-[7px]">
          {stages.map((s) => (
            <span key={s} className="size-2.5 rounded-full bg-brand-300 dark:bg-brand-600" />
          ))}
        </span>
        <span aria-hidden className="text-[13px] font-semibold whitespace-nowrap text-ink-muted">완료</span>
      </div>
    );
  }
  return (
    <div role="img" aria-label={`${stages.length}단계 중 ${stage + 1}단계 ${stages[stage]}${late ? ", 지연" : ""}`} className="flex items-center gap-3">
      <span aria-hidden className="flex items-center gap-[7px]">
        {stages.map((s, i) => (
          <span
            key={s}
            className={`rounded-full ${
              i < stage
                ? "size-2.5 bg-brand-300 dark:bg-brand-600"
                : i === stage
                  ? `size-3.5 ring-4 ${late ? "bg-status-late ring-status-late/20" : "bg-brand-500 ring-brand-500/25"}`
                  : "size-2.5 bg-gray-200 dark:bg-gray-700"
            }`}
          />
        ))}
      </span>
      <span aria-hidden className={`text-[13px] font-semibold tabular-nums whitespace-nowrap ${late ? "text-status-late dark:text-admin-300" : "text-ink"}`}>
        {stage + 1} {stages[stage]}
      </span>
    </div>
  );
}

/** Days until a deadline as Korean office shorthand: D-3 · 오늘 · 2일 지남. */
export function dueLabel(dueIn: number) {
  if (dueIn === 0) return "오늘";
  return dueIn > 0 ? `D-${dueIn}` : `${-dueIn}일 지남`;
}

/** Marks content that is sample data, not real records. */
export function SampleMark() {
  return (
    <span title="실제 데이터가 연결되기 전까지 보여 주는 예시입니다" className="rounded border border-dashed border-line-strong px-1.5 py-px text-[11px] font-medium text-ink-soft">
      예시
    </span>
  );
}

export function EmptyState({ children }: { children: React.ReactNode }) {
  return <p className="rounded-xl border border-dashed border-line-strong px-4 py-6 text-center text-sm text-ink-soft">{children}</p>;
}

export const Loading = () => <p className="text-sm text-ink-soft">불러오는 중…</p>;
