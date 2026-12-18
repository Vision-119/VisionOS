"use client";

import { useCallback, useMemo, useState, useTransition } from "react";
import {
  byDateDesc,
  dday,
  groupByOrg,
  isPending,
  matchesQuery,
  nextItems,
  prefillNextVisit,
  V_REACT,
  visitStats,
  type OrgGroup,
  type Target,
  type TargetStage,
  type Visit,
  type VisitStatus,
} from "../../../../../../lib/sales/visits";
import { deleteVisitAction, setTargetStageAction, setVisitStatusAction } from "../actions";
import { OrgList, ReactChip, StatusChip, VisitCalendar, VisitCard, type CardActions } from "./parts";
import VisitForm, { type FormSeed } from "./VisitForm";

type Tab = "cal" | "done" | "org" | "plan" | "conf";
const TABS: { id: Tab; label: string }[] = [
  { id: "cal", label: "일정" },
  { id: "done", label: "방문 기록" },
  { id: "org", label: "기관별" },
  { id: "plan", label: "방문 계획" },
  { id: "conf", label: "확정됨" },
];
const tabFor = (s: VisitStatus): Tab => (s === "계획" ? "plan" : s === "확정" ? "conf" : "done");
const WD = "일월화수목금토";
const dayLabel = (d: string) => {
  const t = new Date(`${d}T00:00:00`);
  return `${t.getMonth() + 1}월 ${t.getDate()}일 (${WD[t.getDay()]})`;
};

export default function VisitBoard({
  visits,
  targets,
  today,
  canWrite,
  me,
  admin,
}: {
  visits: Visit[];
  targets: Target[];
  today: string;
  canWrite: boolean;
  me: string;
  admin: boolean;
}) {
  const [tab, setTab] = useState<Tab>("cal");
  const [region, setRegion] = useState("");
  const [q, setQ] = useState("");
  const [statusF, setStatusF] = useState("");
  const [reactF, setReactF] = useState("");
  const [day, setDay] = useState<string | null>(null);
  const [month, setMonth] = useState(today.slice(0, 7));
  const [seed, setSeed] = useState<FormSeed | null>(null);
  const [msg, setMsg] = useState<{ text: string; error?: boolean } | null>(null);
  const [view, setView] = useState<"card" | "table">("card");
  const [, start] = useTransition();

  const stats = useMemo(() => visitStats(visits, today), [visits, today]);
  const orgs = useMemo(() => [...new Set(visits.map((v) => v.org))].sort(), [visits]);

  const go = (t: Tab) => {
    setTab(t);
    setStatusF("");
    setReactF("");
    setDay(null);
  };
  const flash = (text: string, error = false) => {
    setMsg({ text, error });
    setTimeout(() => setMsg(null), 4000);
  };

  /* ── what the current tab lists ── */
  const inTab = useMemo(() => {
    const pick: Record<Tab, (v: Visit) => boolean> = {
      cal: () => true,
      done: (v) => !isPending(v.status),
      org: () => true,
      plan: (v) => v.status === "계획",
      conf: (v) => v.status === "확정",
    };
    return visits.filter(pick[tab]);
  }, [visits, tab]);

  const regionCounts = useMemo(() => {
    const c = new Map<string, number>();
    inTab.forEach((v) => c.set(v.region || "기타", (c.get(v.region || "기타") ?? 0) + 1));
    return [...c.entries()].sort((a, b) => b[1] - a[1]);
  }, [inTab]);

  const shown = useMemo(
    () =>
      inTab
        .filter((v) => !region || (v.region || "기타") === region)
        .filter((v) => matchesQuery(v, q))
        .filter((v) => !statusF || v.status === statusF)
        .filter((v) => !reactF || v.react === reactF)
        .sort(byDateDesc),
    [inTab, region, q, statusF, reactF],
  );

  const groups = useMemo(() => {
    const keep = new Set(shown.map((v) => v.id));
    // 기관별: 필터에 걸린 방문이 하나라도 있는 기관을 보여 주되, 그 기관의 이력은 전부 보여 준다.
    return groupByOrg(visits, targets).filter((g: OrgGroup) => g.visits.some((v) => keep.has(v.id)));
  }, [visits, targets, shown]);

  /* ── flows ── */
  const onSaved = useCallback(
    (s: VisitStatus, date: string | null) => {
      setSeed(null);
      flash("저장했습니다.");
      if (tab !== "cal" && tab !== "org") setTab(tabFor(s));
      if (tab === "cal" && date) {
        setMonth(date.slice(0, 7));
        setDay(date);
      }
    },
    [tab],
  );

  const act: CardActions = {
    canWrite,
    me,
    admin,
    onEdit: (v) => setSeed({ ...v, title: isPending(v.status) ? "일정 수정" : "방문 기록 수정" }),
    // 계획·확정한 그 방문을 다녀왔다 → 그 기록이 방문 기록이 된다. 준비 메모는 비고로 옮겨 남긴다.
    onComplete: (v) =>
      setSeed({
        ...v,
        title: "방문 완료 기록",
        status: "완료",
        date: today,
        memo: "",
        note: [v.note, v.memo && `사전조사: ${v.memo}`].filter(Boolean).join("\n"),
      }),
    onConfirm: (v) => {
      if (!v.date) return setSeed({ ...v, title: "일정 확정 — 날짜를 정하세요", status: "확정" });
      start(async () => {
        const r = await setVisitStatusAction(v.id, "확정");
        flash(r?.error ?? `${v.org} 일정을 확정했습니다.`, !!r?.error);
      });
    },
    // 같은 기관에 또 갔다(또는 갈 예정) → 앞 기록은 그대로 두고 새 기록을 더한다.
    onAddNext: (v) => setSeed({ ...prefillNextVisit(v, "완료", today), title: `${v.org} · 새 방문 기록` }),
    onDelete: async (v) => {
      const r = await deleteVisitAction(v.id);
      flash(r?.error ?? "지웠습니다.", !!r?.error);
    },
  };

  const onStage = (g: OrgGroup, stage: TargetStage) =>
    start(async () => {
      const r = await setTargetStageAction(g.region, g.org, stage, "");
      flash(r?.error ?? `${g.org}: ${stage === "계약" ? "계약 완료로 표시했습니다. 방문 이력은 그대로 남습니다." : stage === "중단" ? "영업 중단으로 표시했습니다." : "다시 영업 중으로 바꿨습니다."}`, !!r?.error);
    });

  const newSeed = (status: VisitStatus, date: string | null = status === "완료" ? today : null): FormSeed => ({
    status,
    date,
    region,
    title: status === "완료" ? "방문 기록 추가" : "일정 추가",
  });

  /* ── tiles ── */
  const tiles: { label: string; value: React.ReactNode; sub: string; tab: Tab; dot: string }[] = [
    { label: "다가오는 일정", value: stats.upcoming, sub: stats.nearest ? `가까운 일정 ${stats.nearest}` : "날짜 잡힌 계획 없음", tab: "cal", dot: "bg-amber-500" },
    { label: "다음 할 일", value: stats.followUps, sub: "후속 조치가 남은 방문", tab: "cal", dot: "bg-amber-500" },
    { label: "방문 기록", value: stats.done, sub: `기관 ${stats.orgs}곳 · 이번 달 ${stats.doneThisMonth}건`, tab: "done", dot: "bg-brand-500" },
    {
      label: "호응도",
      value: (
        <span className="flex gap-1.5 text-sm">
          {(["○", "△", "×"] as const).map((r) => (
            <span key={r} className="flex items-center gap-1">
              <ReactChip react={r} />
              <b className="text-ink">{stats.react[r]}</b>
            </span>
          ))}
        </span>
      ),
      sub: `완료 ${stats.completed} · 못만남 ${stats.missed}`,
      tab: "org",
      dot: "bg-brand-500",
    },
    { label: "미방문 계획", value: stats.plans, sub: `일정 잡힌 곳 ${stats.plansDated} · 확정 ${stats.confirmed}`, tab: "plan", dot: "bg-amber-500" },
  ];
  const counts: Record<Tab, number> = { cal: stats.upcoming, done: stats.done, org: groupByOrg(visits, targets).length, plan: stats.plans, conf: stats.confirmed };

  const upcoming = visits.filter((v) => isPending(v.status) && v.date && v.date >= today).sort((a, b) => a.date!.localeCompare(b.date!));
  const followUps = visits.filter((v) => !isPending(v.status) && v.next.trim()).sort(byDateDesc);
  const dayVisits = day ? visits.filter((v) => v.date === day) : [];

  return (
    <div>
      {/* 요약 */}
      <section className="overflow-hidden rounded-2xl border border-line bg-surface">
        <div className="flex flex-wrap items-center gap-3 border-b border-line bg-sunk/60 px-5 py-3">
          <h2 className="text-lg font-bold text-ink">
            영업 현황 <span className="text-ink-soft">:</span> <span className="text-accent">{dayLabel(today)}</span>
          </h2>
          {canWrite && (
            <div className="ml-auto flex gap-2">
              <button type="button" onClick={() => setSeed(newSeed("계획"))} className="rounded-lg border border-line px-3 py-2 text-sm font-semibold text-ink hover:bg-sunk">
                + 일정
              </button>
              <button type="button" onClick={() => setSeed(newSeed("완료"))} className="rounded-lg bg-button px-4 py-2 text-sm font-bold text-button-ink hover:bg-button-hover">
                + 방문 기록
              </button>
            </div>
          )}
        </div>
        <div className="grid grid-cols-2 md:grid-cols-5">
          {tiles.map((t, i) => (
            <button
              key={t.label}
              type="button"
              onClick={() => go(t.tab)}
              className={`flex min-w-0 flex-col gap-1.5 border-line px-5 py-4 text-left hover:bg-sunk ${i ? "md:border-l" : ""} ${i > 1 ? "border-t md:border-t-0" : ""} ${i % 2 ? "border-l" : ""} ${i === 4 ? "col-span-2 md:col-span-1" : ""}`}
            >
              <span className="flex items-center gap-1.5 text-[13px] font-semibold text-ink-muted">
                <span aria-hidden className={`size-2 rounded-full ${t.dot}`} />
                {t.label}
              </span>
              <b className="text-2xl leading-tight text-ink tabular-nums">{t.value}</b>
              <span className="truncate text-xs text-ink-soft">{t.sub}</span>
            </button>
          ))}
        </div>
      </section>

      {!canWrite && <p className="mt-3 rounded-lg border border-dashed border-line px-3 py-2 text-[13px] text-ink-soft">보기 전용입니다. 기록은 영업본부 구성원과 관리자가 남깁니다.</p>}
      <p className="mt-3 text-[13px] text-ink-soft">
        같은 기관에 다시 가면 앞 기록을 지우거나 고치지 말고 <b className="text-ink">「+ 이 기관 방문 추가」</b>로 새 기록을 더하세요. 방문은 계약될 때까지 기관별로 쌓이고, 계약되면 기관별에서 「계약 완료」로 닫습니다.
      </p>

      {/* 탭 */}
      <div role="tablist" className="mt-4 flex gap-1 overflow-x-auto border-b border-line">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            type="button"
            aria-selected={tab === t.id}
            onClick={() => go(t.id)}
            className={`flex items-center gap-1.5 border-b-[3px] px-3.5 py-2.5 text-[15px] font-semibold whitespace-nowrap ${tab === t.id ? "border-accent text-ink" : "border-transparent text-ink-soft hover:text-ink"}`}
          >
            {t.label}
            <small className={`rounded-full px-1.5 text-xs ${tab === t.id ? "bg-accent/15 text-accent" : "bg-sunk text-ink-soft"}`}>{counts[t.id]}</small>
          </button>
        ))}
      </div>

      {/* 필터 */}
      {tab !== "cal" && (
        <div className="mt-3 space-y-2">
          <div className="flex flex-wrap gap-1.5">
            {[["", inTab.length] as [string, number], ...regionCounts].map(([r, n]) => (
              <button
                key={r || "all"}
                type="button"
                onClick={() => setRegion(r)}
                className={`rounded-full border px-3 py-1 text-[13px] ${region === r ? "border-ink bg-ink text-surface" : "border-line text-ink-muted hover:bg-sunk"}`}
              >
                {r || "전체"} <small className="opacity-70">{n}</small>
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="기관·담당자·내용 검색"
              className="min-w-52 flex-1 rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink"
            />
            {(tab === "done" || tab === "org") && (
              <>
                <select value={statusF} onChange={(e) => setStatusF(e.target.value)} className="rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink" aria-label="상태">
                  <option value="">상태 전체</option>
                  <option>완료</option>
                  <option>못만남</option>
                </select>
                <select value={reactF} onChange={(e) => setReactF(e.target.value)} className="rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink" aria-label="호응도">
                  <option value="">호응도 전체</option>
                  {Object.entries(V_REACT).map(([k, l]) => (
                    <option key={k} value={k}>
                      {k} {l}
                    </option>
                  ))}
                </select>
              </>
            )}
            {tab === "done" && (
              <div className="inline-flex rounded-lg border border-line bg-surface p-0.5">
                {(["card", "table"] as const).map((v) => (
                  <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} className={`rounded-md px-3 py-1.5 text-[13px] font-semibold ${view === v ? "bg-ink text-surface" : "text-ink-soft"}`}>
                    {v === "card" ? "카드" : "목록"}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <div className="mt-4">
        {tab === "cal" && (
          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(300px,1fr)]">
            <VisitCalendar visits={visits} month={month} setMonth={setMonth} today={today} day={day} setDay={setDay} />
            <aside className="space-y-4">
              {day ? (
                <section className="rounded-2xl border border-line bg-surface p-4">
                  <h3 className="mb-3 flex items-center gap-2 text-[15px] font-bold text-ink">
                    {dayLabel(day)} <small className="font-medium text-ink-soft">{dayVisits.length}건</small>
                    <button type="button" onClick={() => setDay(null)} className="ml-auto grid size-7 place-items-center rounded-lg text-ink-soft hover:bg-sunk" aria-label="날짜 선택 해제">
                      ✕
                    </button>
                  </h3>
                  <div className="space-y-2">
                    {dayVisits.map((v) => (
                      <VisitCard key={v.id} v={v} today={today} act={act} />
                    ))}
                    {!dayVisits.length && <p className="text-[13px] text-ink-soft">이날 기록이 없습니다.</p>}
                  </div>
                  {canWrite && (
                    <div className="mt-3 flex gap-2">
                      <button type="button" onClick={() => setSeed(newSeed(day > today ? "계획" : "완료", day))} className="flex-1 rounded-lg border border-dashed border-line py-2 text-[13px] text-accent hover:bg-sunk">
                        + {day > today ? "이날 일정 추가" : "이날 방문 기록"}
                      </button>
                    </div>
                  )}
                </section>
              ) : (
                <>
                  <SideList title="다가오는 일정" list={upcoming.slice(0, 6)} empty="날짜가 잡힌 일정이 없습니다." today={today} pick={(v) => (setMonth(v.date!.slice(0, 7)), setDay(v.date))} />
                  <SideList title="다음 할 일" list={followUps.slice(0, 6)} empty="남은 후속 조치가 없습니다." today={today} pick={(v) => (v.date ? (setMonth(v.date.slice(0, 7)), setDay(v.date)) : go("done"))} next />
                </>
              )}
            </aside>
          </div>
        )}

        {tab === "done" && (view === "card" ? <ByDate visits={shown} today={today} act={act} /> : <Sheet visits={shown} act={act} />)}
        {tab === "org" && <OrgList groups={groups} today={today} act={act} onStage={onStage} />}
        {tab === "plan" && <ByRegion visits={shown} today={today} act={act} />}
        {tab === "conf" && <ByDate visits={[...shown].sort((a, b) => (a.date ?? "9").localeCompare(b.date ?? "9"))} today={today} act={act} undated="날짜 미정" />}
      </div>

      {msg && (
        <div role="status" className={`fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-lg px-4 py-2.5 text-sm font-semibold text-white shadow-lg ${msg.error ? "bg-status-late" : "bg-ink"}`}>
          {msg.text}
        </div>
      )}
      {seed && <VisitForm key={seed.id ?? seed.title} seed={seed} orgs={orgs} onClose={() => setSeed(null)} onSaved={onSaved} />}
    </div>
  );
}

/* ───────── lists ───────── */

function SideList({ title, list, empty, today, pick, next = false }: { title: string; list: Visit[]; empty: string; today: string; pick: (v: Visit) => void; next?: boolean }) {
  return (
    <section className="rounded-2xl border border-line bg-surface p-4">
      <h3 className="mb-2 text-[15px] font-bold text-ink">{title}</h3>
      {list.length ? (
        <ul className="space-y-0.5">
          {list.map((v) => (
            <li key={v.id}>
              <button type="button" onClick={() => pick(v)} className={`flex w-full items-center gap-3 rounded-lg border-l-[3px] px-2.5 py-2 text-left hover:bg-sunk ${next ? "border-brand-500" : "border-amber-500"}`}>
                <span className="flex w-16 shrink-0 flex-col">
                  <b className="text-sm text-status-progress dark:text-amber-300">{!next && v.date ? dday(v.date, today) : (v.date?.slice(5) ?? "-")}</b>
                  <small className="text-xs text-ink-soft">{v.region || "기타"}</small>
                </span>
                <span className="flex min-w-0 flex-col">
                  <b className="truncate text-sm text-ink">{v.org}</b>
                  <small className="truncate text-xs text-ink-soft">{next ? nextItems(v.next)[0] : [v.dept, v.status].filter(Boolean).join(" · ")}</small>
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[13px] text-ink-soft">{empty}</p>
      )}
    </section>
  );
}

function ByDate({ visits, today, act, undated = "날짜 없음" }: { visits: Visit[]; today: string; act: CardActions; undated?: string }) {
  if (!visits.length) return <p className="py-10 text-center text-sm text-ink-soft">조건에 맞는 기록이 없습니다.</p>;
  const days: [string, Visit[]][] = [];
  visits.forEach((v) => {
    const k = v.date ?? "";
    const last = days[days.length - 1];
    if (last && last[0] === k) last[1].push(v);
    else days.push([k, [v]]);
  });
  return (
    <div className="space-y-5">
      {days.map(([d, list]) => (
        <section key={d || "none"} className="grid gap-3 md:grid-cols-[84px_minmax(0,1fr)]">
          <div className="border-b-2 border-accent pb-1 md:sticky md:top-20 md:self-start md:border-b-0 md:border-t-[3px] md:pt-1 md:pb-0">
            {d ? (
              <>
                <b className="text-2xl text-ink tabular-nums">{Number(d.slice(8))}</b>
                <span className="ml-2 text-[13px] text-ink-soft md:ml-0 md:block">
                  {Number(d.slice(5, 7))}월 ({WD[new Date(`${d}T00:00:00`).getDay()]})
                </span>
              </>
            ) : (
              <b className="text-sm text-ink-soft">{undated}</b>
            )}
          </div>
          <div className="space-y-2.5">
            {list.map((v) => (
              <VisitCard key={v.id} v={v} today={today} act={act} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function ByRegion({ visits, today, act }: { visits: Visit[]; today: string; act: CardActions }) {
  if (!visits.length) return <p className="py-10 text-center text-sm text-ink-soft">방문 계획이 없습니다.</p>;
  const by = new Map<string, Visit[]>();
  visits.forEach((v) => by.set(v.region || "기타", [...(by.get(v.region || "기타") ?? []), v]));
  return (
    <div className="space-y-5">
      {[...by.entries()].map(([r, list]) => (
        <section key={r}>
          <h3 className="mb-2 text-[15px] font-bold text-ink">
            {r} <small className="font-medium text-ink-soft">{list.length}곳</small>
          </h3>
          <div className="space-y-2.5">
            {list
              .sort((a, b) => (a.date ?? "9").localeCompare(b.date ?? "9"))
              .map((v) => (
                <VisitCard key={v.id} v={v} today={today} act={act} />
              ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function Sheet({ visits, act }: { visits: Visit[]; act: CardActions }) {
  const cols = ["#", "방문일", "상태", "광역", "기관명", "방문 부서", "직책", "담당자", "연락처", "이메일", "호응도", "면담 내용", "다음 할 일", "비고", "작성"];
  return (
    <div className="max-h-[calc(100vh-14rem)] overflow-auto rounded-xl border border-line bg-surface">
      <table className="min-w-full border-separate border-spacing-0 text-[13px]">
        <thead>
          <tr>
            {[...cols, ...(act.canWrite ? [""] : [])].map((c) => (
              <th key={c} className="sticky top-0 z-10 border-r border-b border-line bg-sunk px-2.5 py-2 text-left font-bold whitespace-nowrap text-ink-muted">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {visits.map((v, i) => (
            <tr key={v.id} className="align-top hover:bg-sunk">
              <td className="border-r border-b border-line px-2.5 py-1.5 text-right text-ink-soft tabular-nums">{i + 1}</td>
              <td className="border-r border-b border-line px-2.5 py-1.5 whitespace-nowrap tabular-nums">{v.date ?? "-"}</td>
              <td className="border-r border-b border-line px-2.5 py-1.5">
                <StatusChip status={v.status} />
              </td>
              <td className="border-r border-b border-line px-2.5 py-1.5 whitespace-nowrap">{v.region}</td>
              <td className="border-r border-b border-line px-2.5 py-1.5 font-semibold whitespace-nowrap">{v.org}</td>
              <td className="max-w-52 border-r border-b border-line px-2.5 py-1.5">{v.dept}</td>
              <td className="border-r border-b border-line px-2.5 py-1.5 whitespace-nowrap">{v.pos}</td>
              <td className="border-r border-b border-line px-2.5 py-1.5 whitespace-nowrap">{v.name}</td>
              <td className="border-r border-b border-line px-2.5 py-1.5 whitespace-nowrap tabular-nums">{v.tel}</td>
              <td className="border-r border-b border-line px-2.5 py-1.5">{v.email}</td>
              <td className="border-r border-b border-line px-2.5 py-1.5 text-center">{v.react ?? ""}</td>
              <td className="max-w-96 min-w-64 border-r border-b border-line px-2.5 py-1.5">
                <span className="line-clamp-3 whitespace-pre-line">{v.memo}</span>
              </td>
              <td className="max-w-60 min-w-44 border-r border-b border-line px-2.5 py-1.5 text-status-progress dark:text-amber-300">
                <span className="line-clamp-3 whitespace-pre-line">{v.next}</span>
              </td>
              <td className="max-w-60 border-r border-b border-line px-2.5 py-1.5 text-ink-soft">
                <span className="line-clamp-3 whitespace-pre-line">{v.note}</span>
              </td>
              <td className="border-r border-b border-line px-2.5 py-1.5 whitespace-nowrap text-ink-soft">{v.createdBy ?? (v.source !== "web" ? "엑셀" : "")}</td>
              {act.canWrite && (
                <td className="border-b border-line px-2.5 py-1.5 whitespace-nowrap">
                  <button type="button" onClick={() => act.onAddNext(v)} className="mr-1 rounded border border-line px-2 py-0.5 text-xs text-accent hover:bg-sunk">
                    + 방문
                  </button>
                  {/* 다녀온 기록은 작성자·관리자만 고친다 (서버도 같은 규칙). */}
                  {(isPending(v.status) || act.admin || (!!v.createdByEmail && v.createdByEmail === act.me)) && (
                    <button type="button" onClick={() => act.onEdit(v)} className="rounded border border-line px-2 py-0.5 text-xs text-ink-muted hover:bg-sunk">
                      수정
                    </button>
                  )}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
