import type { ProjectListItem } from "../../../../../../lib/repo/projects";
import { TABS, TAB_OF, stagesOf } from "../../../../../../lib/sales/rules";

/** 상단 KPI 띠: 진행 중 · 분류별 · 평균 서류 준비율 · 입금 대기. */
export function KpiStrip({ projects }: { projects: ProjectListItem[] }) {
  const run = projects.filter((p) => p.status === "run");
  const lead = projects.filter((p) => p.status === "lead").length;
  const done = projects.filter((p) => p.status === "done").length;
  const rates = run.map((p) => (p.docsTotal ? p.docsDone / p.docsTotal : 0));
  const avg = rates.length ? Math.round((rates.reduce((a, b) => a + b, 0) / rates.length) * 100) : 0;
  const waiting = run.filter((p) => {
    const name = stagesOf(p.type, p.status)[p.stage]?.n ?? "";
    return name.includes("세금계산서") || name.includes("대금청구");
  }).length;

  const items: { label: string; value: string; sub: string }[] = [
    { label: "진행 중 사업", value: `${run.length}건`, sub: `영업 중 ${lead} · 완료 ${done}` },
    {
      label: "분류별 진행",
      value: `${run.length}건`,
      sub: TABS.map(([k, label]) => `${label} ${run.filter((p) => TAB_OF[p.type] === k).length}`).join(" · "),
    },
    { label: "평균 서류 준비율", value: `${avg}%`, sub: "진행 중 사업 기준" },
    { label: "입금 대기", value: `${waiting}건`, sub: "세금계산서 · 대금청구 단계" },
  ];

  return (
    <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {items.map((it) => (
        <div key={it.label} className="rounded-2xl border border-line bg-surface p-4">
          <dt className="text-xs font-medium text-ink-soft">{it.label}</dt>
          <dd className="mt-1 text-2xl font-bold tabular-nums text-ink">{it.value}</dd>
          <dd className="mt-1 text-xs text-ink-muted">{it.sub}</dd>
        </div>
      ))}
    </dl>
  );
}
