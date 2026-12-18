import Link from "next/link";
import { Icon } from "../../../../../../components/shell/Icon";
import type { ProjectListItem } from "../../../../../../lib/repo/projects";
import { isBillingStage, TABS, type TabKey } from "../../../../../../lib/sales/rules";

// 영업팀 현황(/sales)과 사업 현황판(/sales/projects)이 함께 쓰는 조각.
// 구성은 artifact 「VS 영업본부 현황판」을 따르고, 색·모양은 VISION OS 토큰(globals.css)을 쓴다. 값은 주소(searchParams)로.

export const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
export const NO_OWNER = "미지정";

/** 연도: 주소의 ?year=, 없으면 올해(한국 시간), 올해 사업이 없으면 가장 최근 연도. */
export function pickYear(projects: ProjectListItem[], raw: string): { year: number; years: number[] } {
  const years = [...new Set(projects.map((p) => p.year).filter((y) => Number.isFinite(y)))].sort((a, b) => b - a);
  const now = Number(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric" }).format(new Date()));
  const asked = Number(raw);
  const year = years.includes(asked) ? asked : years.includes(now) ? now : (years[0] ?? now);
  return { year, years };
}

export const isTab = (v: string): v is TabKey => TABS.some(([k]) => k === v);
export const ownerOf = (p: ProjectListItem) => p.owner || NO_OWNER;
export const billing = (list: ProjectListItem[]) => list.filter((p) => isBillingStage(p.type, p.status, p.stage));
export const fmtAt = (iso: string) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul", dateStyle: "short", timeStyle: "short" }).format(new Date(iso));

/** 주소 만들기: 빈 값은 빼고. */
export function href(path: string, params: Record<string, string | number | undefined>) {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "") sp.set(k, String(v));
  const s = sp.toString();
  return s ? `${path}?${s}` : path;
}

export const chip = (on: boolean) =>
  `inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-sm font-semibold whitespace-nowrap transition-colors ${
    on ? "bg-button text-button-ink" : "border border-line-strong bg-surface text-ink-muted hover:bg-sunk"
  }`;

/** 숫자 배지 (탭 옆). */
export const countBadge = (on: boolean, tone: "ink" | "brand" = "ink") =>
  `min-w-5 rounded-full border px-1.5 text-center text-xs tabular-nums ${
    on ? (tone === "ink" ? "border-ink bg-ink text-surface" : "border-transparent bg-button text-button-ink") : "border-line bg-sunk text-ink-muted"
  }`;

export type TopTab = { key: string; label: string; href: string; count?: number; hint?: string };

/** 맨 위 흰 띠 (artifact 상단 바): 왼쪽 탭 · 오른쪽 기준 시각 · 연도. 본문 여백을 넘어 가로 끝까지. */
export function TopBar({
  tabs,
  active,
  label,
  syncedAt,
  year,
  years,
  total,
  yearHref,
}: {
  tabs: TopTab[];
  active: string;
  label: string;
  syncedAt: string | null;
  year: number;
  years: number[];
  total: number;
  yearHref: (y: number) => string;
}) {
  return (
    <div className="-mx-4 -mt-8 mb-6 flex flex-wrap items-center gap-x-4 border-b border-line bg-surface px-4 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
      <nav aria-label={label} className="flex min-h-14 items-stretch gap-1 overflow-x-auto">
        {tabs.map((t) => {
          const on = t.key === active;
          return (
            <Link
              key={t.key}
              href={t.href}
              title={t.hint}
              aria-current={on ? "page" : undefined}
              className={`flex items-center gap-2 border-b-2 px-4 text-[16.5px] whitespace-nowrap ${
                on ? "border-ink font-semibold text-ink" : "border-transparent font-medium text-ink-soft hover:text-ink"
              }`}
            >
              {t.label}
              {t.count !== undefined && <span className={countBadge(on)}>{t.count}</span>}
            </Link>
          );
        })}
      </nav>
      <span className="flex-1" />
      <span className="py-2 text-[13.5px] text-ink-muted">
        <b className="font-semibold text-ink">기준</b> {syncedAt ? `${fmtAt(syncedAt)} · Z: 폴더 동기화` : "동기화 전"} · {year}년 사업 {total}건
      </span>
      {years.length > 1 && (
        <nav aria-label="연도" className="py-2">
          <details className="group relative">
            <summary className="flex h-9 cursor-pointer list-none items-center gap-2 rounded-md border border-line-strong bg-surface px-3 text-sm font-semibold tabular-nums text-ink hover:bg-sunk [&::-webkit-details-marker]:hidden">
              {year}년
              <Icon name="chevron" className="size-3 rotate-90 text-ink-muted transition-transform group-open:-rotate-90" />
            </summary>
            <div className="absolute right-0 top-full z-30 mt-1 min-w-full overflow-hidden rounded-lg border border-line bg-surface py-1 shadow-lg">
              {years.map((y) => (
                <Link
                  key={y}
                  href={yearHref(y)}
                  aria-current={y === year ? "page" : undefined}
                  className={`block whitespace-nowrap px-3 py-2 text-sm tabular-nums ${
                    y === year ? "bg-sunk font-semibold text-ink" : "text-ink-muted hover:bg-sunk hover:text-ink"
                  }`}
                >
                  {y}년
                </Link>
              ))}
            </div>
          </details>
        </nav>
      )}
    </div>
  );
}

/** 페이지 제목 (artifact: 작은 위 글씨 + 큰 제목). */
export function BoardTitle({ eyebrow, title }: { eyebrow: string; title: string }) {
  return (
    <div className="mb-5">
      <p className="text-xs text-ink-soft">{eyebrow}</p>
      <h1 className="mt-1 text-[26px] font-bold tracking-tight text-ink">{title}</h1>
    </div>
  );
}

/** 큰 숫자 카드. pay = 입금 대기(왼쪽 색 띠 · 상태색). */
export function Stat({ label, value, sub, pay, href: to }: { label: string; value: number; sub?: string; pay?: boolean; href?: string }) {
  const cls = `flex flex-col rounded-2xl border border-line bg-surface px-5 py-4 ${pay ? "border-l-[3px] border-l-status-progress" : ""}`;
  const body = (
    <>
      <p className="text-[15px] text-ink-muted">{label}</p>
      <p className={`mt-auto pt-2 text-[40px] leading-tight font-bold tabular-nums ${pay ? "text-status-progress" : "text-ink"}`}>{value}건</p>
      {sub && <p className="text-sm text-ink-soft">{sub}</p>}
    </>
  );
  return to ? (
    <Link href={to} className={`${cls} transition-colors hover:bg-sunk`}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

/** 칸으로 나눈 숫자 카드 (분류별 · 단계별). */
export function SplitStat({ title, cells }: { title: string; cells: { label: string; value: number; sub?: string; href?: string }[] }) {
  return (
    <div className="rounded-2xl border border-line bg-surface px-3 py-4">
      <p className="px-2 text-[15px] text-ink-muted">{title}</p>
      <ul className="mt-2 grid divide-x divide-line" style={{ gridTemplateColumns: `repeat(${cells.length}, minmax(0, 1fr))` }}>
        {cells.map((c) => {
          const inner = (
            <>
              <span className="block text-[30px] leading-tight font-bold tabular-nums text-ink">
                {c.value}
                <span className="ml-0.5 text-xs font-medium text-ink-soft">건</span>
              </span>
              <span className="block truncate text-[14px] text-ink">{c.label}</span>
              {c.sub && <span className="block text-xs text-ink-soft">{c.sub}</span>}
            </>
          );
          return (
            <li key={c.label} className="px-1 text-center">
              {c.href ? (
                <Link href={c.href} className="block rounded-lg py-1 hover:bg-sunk">
                  {inner}
                </Link>
              ) : (
                <div className="py-1">{inner}</div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** 목록 판 (artifact copanel): 머리(탭·도구) + 몸통. */
export function Panel({ head, children, id }: { head?: React.ReactNode; children: React.ReactNode; id?: string }) {
  return (
    <section id={id} className="overflow-clip rounded-2xl border border-line bg-surface">
      {head && <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-2 border-b border-line px-4">{head}</div>}
      {children}
    </section>
  );
}
