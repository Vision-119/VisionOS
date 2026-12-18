import Link from "next/link";
import { StatusBadge } from "../../../../../../components/ui";
import type { ProjectListItem } from "../../../../../../lib/repo/projects";
import { isBillingStage, stagesOf } from "../../../../../../lib/sales/rules";

// 사업 현황판의 목록 조각 (artifact 「VS 영업본부 현황판」 모양): 발주처 머리글자 배지 · 단계 고리 · 서류 준비 고리.

export function FolderBadge({ link }: { link: ProjectListItem["folderLink"] }) {
  if (link === "pending") return <StatusBadge status="request">폴더 대기</StatusBadge>;
  if (link === "candidate") return <StatusBadge status="progress">연결 후보</StatusBadge>;
  return null;
}

/** 목록 열: 사업 · 현재 단계 · 담당자 · 납기 · 서류 준비 · › */
export const ROW_COLS = "md:grid-cols-[minmax(0,1.8fr)_minmax(0,1.3fr)_7rem_6rem_8rem_1rem]";

// 컬러 시스템의 부서 라벨 색을 빌려 쓴다 (밝은 바탕 + 진한 글자, 다크 모드에서도 같은 글자색).
const AVATAR = ["bg-dept-sales", "bg-dept-tech-sales", "bg-dept-pr", "bg-dept-production", "bg-dept-rnd", "bg-dept-management", "bg-dept-design"];
/** 발주처 머리글자 배지 (이름마다 같은 색). */
export function ClientAvatar({ name, size = "sm" }: { name: string; size?: "sm" | "lg" }) {
  const n = name.trim() || "?";
  let h = 0;
  for (const ch of n) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const cls = size === "lg" ? "size-9 rounded-2xl text-[15px]" : "size-5 rounded-[5px] text-[11px]";
  return (
    <span aria-hidden className={`inline-grid shrink-0 place-items-center font-bold text-gray-900 ${cls} ${AVATAR[h % AVATAR.length]}`}>
      {n.replace(/^\(주\)|^㈜/, "").trim().charAt(0)}
    </span>
  );
}

/** 진행 고리 (가운데 글자). tone: 보통 = 브랜드, pay = 입금 대기(노랑), done = 완료(초록). */
export function Ring({ value, total, size = 40, label, tone = "run" }: { value: number; total: number; size?: number; label: string; tone?: "run" | "pay" | "done" | "lead" }) {
  const r = size / 2 - 3;
  const c = 2 * Math.PI * r;
  const pct = total ? Math.min(1, value / total) : 0;
  const stroke = { run: "stroke-brand-600", pay: "stroke-status-progress", done: "stroke-status-done", lead: "stroke-gray-400" }[tone];
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="shrink-0" aria-hidden>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth="4" className="stroke-line" />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        strokeWidth="4"
        strokeLinecap="round"
        strokeDasharray={`${pct * c} ${c}`}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
        className={stroke}
      />
      <text x="50%" y="50%" dominantBaseline="central" textAnchor="middle" className="fill-ink-muted text-[9.5px] font-semibold">
        {label}
      </text>
    </svg>
  );
}

/** 현재 단계: 고리 + 「n단계」 + 단계 이름. */
export function StageCell({ p }: { p: ProjectListItem }) {
  const stages = stagesOf(p.type, p.status).map((s) => s.n);
  const stage = Math.min(Math.max(p.stage, 0), stages.length - 1);
  const pay = isBillingStage(p.type, p.status, p.stage);
  const tone = p.status === "done" ? "done" : p.status === "lead" ? "lead" : pay ? "pay" : "run";
  const color = { run: "text-brand-700 dark:text-brand-300", pay: "text-status-progress", done: "text-status-done", lead: "text-ink-soft" }[tone];
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <Ring value={stage + 1} total={stages.length} label={`${stage + 1}/${stages.length}`} tone={tone} />
      <span className="min-w-0 leading-tight">
        <b className={`block text-[13px] ${color}`}>{p.status === "done" ? "완료" : p.status === "lead" ? "영업 중" : `${stage + 1}단계`}</b>
        <span className="block truncate text-[13px] text-ink-muted">{stages[stage]}</span>
      </span>
    </span>
  );
}

/** 서류 준비: 고리(%) + 「준비 / 전체」. */
export function DocsCell({ p }: { p: ProjectListItem }) {
  const pct = p.docsTotal ? Math.round((p.docsDone / p.docsTotal) * 100) : 0;
  return (
    <span className="flex items-center gap-2.5 text-[13px] tabular-nums text-ink-muted">
      <Ring value={p.docsDone} total={p.docsTotal} size={34} label={`${pct}%`} />
      {p.docsDone} / {p.docsTotal}
    </span>
  );
}

/** 사업 현황판의 한 줄. */
export function ProjectRow({ p }: { p: ProjectListItem }) {
  const sub = [p.client || "발주처 미정", p.dept].filter(Boolean).join(" · ");
  return (
    <li>
      <Link href={`/sales/projects/${p.id}`} className={`grid items-center gap-x-4 gap-y-2 px-5 py-3.5 hover:bg-sunk ${ROW_COLS}`}>
        <span className="min-w-0">
          <span className="flex min-w-0 items-center gap-2">
            <span className="truncate text-[15.5px] font-medium text-ink">{p.name}</span>
            <FolderBadge link={p.folderLink} />
          </span>
          <span className="mt-1 flex min-w-0 items-center gap-1.5 text-[13px] text-ink-soft">
            <ClientAvatar name={p.client} />
            <span className="truncate">{sub}</span>
            {p.projectNo && <span className="shrink-0 font-mono text-[12px] tracking-tight text-ink-muted" title="사업번호">{p.projectNo}</span>}
            {p.tag && <span className="shrink-0 rounded-full bg-sunk px-2 text-[11px] text-status-done">{p.tag}</span>}
          </span>
        </span>
        <StageCell p={p} />
        <span className="truncate text-sm text-ink-muted">{p.owner || "–"}</span>
        <span className={`text-sm tabular-nums ${p.dueDate ? "text-ink" : "text-ink-soft"}`}>{p.dueDate ?? "확인 필요"}</span>
        <DocsCell p={p} />
        <span aria-hidden className="hidden text-lg text-ink-soft md:block">
          ›
        </span>
      </Link>
    </li>
  );
}
