import Link from "next/link";
import { TABS, type TabKey } from "../../../../../../lib/sales/rules";

export type StKey = "run" | "lead" | "done";
export const STATUSES: [StKey, string][] = [
  ["run", "진행"],
  ["lead", "영업 중"],
  ["done", "완료"],
];

export const hrefOf = (tab: TabKey | "", st: StKey, q: string) => {
  const sp = new URLSearchParams();
  if (tab) sp.set("tab", tab);
  if (st !== "run") sp.set("st", st);
  if (q) sp.set("q", q);
  const s = sp.toString();
  return s ? `/sales?${s}` : "/sales";
};

const chip = (on: boolean) =>
  `inline-flex h-9 items-center rounded-full px-4 text-sm font-semibold whitespace-nowrap transition-colors ${
    on ? "bg-button text-button-ink" : "border border-line-strong bg-surface text-ink-muted hover:bg-sunk"
  }`;

/** 유형 탭 · 상태 · 검색. 서버에서 그리고, 값은 주소(searchParams)로 주고받는다. */
export function BoardFilters({ tab, st, q, counts }: { tab: TabKey | ""; st: StKey; q: string; counts: Record<string, number> }) {
  return (
    <div className="grid gap-3">
      <nav aria-label="유형" className="flex flex-wrap gap-2">
        <Link href={hrefOf("", st, q)} className={chip(tab === "")} aria-current={tab === "" ? "page" : undefined}>
          전체 {counts.all ?? 0}
        </Link>
        {TABS.map(([k, label, hint]) => (
          <Link key={k} href={hrefOf(k, st, q)} className={chip(tab === k)} aria-current={tab === k ? "page" : undefined} title={hint}>
            {label} {counts[k] ?? 0}
          </Link>
        ))}
      </nav>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="상태" className="inline-flex rounded-lg border border-line-strong bg-surface p-0.5">
          {STATUSES.map(([k, label]) => (
            <Link
              key={k}
              href={hrefOf(tab, k, q)}
              aria-current={st === k ? "page" : undefined}
              className={`rounded-md px-3.5 py-1.5 text-sm font-semibold ${st === k ? "bg-sunk text-ink" : "text-ink-soft hover:text-ink"}`}
            >
              {label}
            </Link>
          ))}
        </nav>
        <form action="/sales" method="get" role="search" className="flex gap-2">
          {tab && <input type="hidden" name="tab" value={tab} />}
          {st !== "run" && <input type="hidden" name="st" value={st} />}
          <input
            name="q"
            defaultValue={q}
            placeholder="발주처 · 사업명 검색"
            aria-label="발주처 · 사업명 검색"
            className="h-10 w-56 rounded-lg border border-line-strong bg-surface px-3 text-sm text-ink placeholder:text-ink-soft"
          />
          <button type="submit" className="inline-flex h-10 items-center rounded-lg border border-line-strong bg-surface px-4 text-sm font-semibold text-ink hover:bg-sunk">
            검색
          </button>
        </form>
      </div>
    </div>
  );
}
