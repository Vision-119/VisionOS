"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { bottomLinks, TEAM_DOT, topLinks as commonTop, type IconName, type NavLink } from "../../lib/menu";
import ProfileMenu from "../ProfileMenu";
import { Icon } from "./Icon";
import { stopPreview } from "../../lib/previewActions";
import type { Notification } from "../../lib/repo/requests";
import { markReadAction } from "../../app/(main)/(shared)/requests/actions";
import PreviewPicker, { type PreviewState, type PreviewTeam } from "./PreviewPicker";

/** count: number shown at the right; alert: show it red (요청함 with late requests). */
export type SideLink = NavLink & { count?: number; alert?: boolean };
/** division: the division the department belongs to (itself for a division); departments of one division fold together. */
export type DeptSection = { teamId: string; name: string; division?: string; links: SideLink[] };

// 묶음 안에서 맨 위에 올 부서 (2026-12-15: 영업기획팀을 영업본부 위로). 나머지는 원래 순서.
const SECTION_FIRST = ["sales-planning"];
// 본부 묶음: 위에 본부 이름 구분선 + 본부 대시보드(부서 묶음 바깥), 아래에 부서들.
const DIVISION_DASHBOARD: Record<string, { title: string; link: SideLink }> = {
  sales: { title: "영업본부", link: { href: "/sales/dashboard", label: "영업본부 대시보드", icon: "chart" } },
};
// 묶음 안에서 본부 자신의 메뉴(사업 현황판 등 계약 사업 수행)는 「영업팀」으로 부른다 (2026-12-15). 조직도 이름은 그대로.
const SECTION_NAME: Record<string, string> = { sales: "영업팀" };
const sectionName = (s: DeptSection, grouped: boolean) => (grouped ? (SECTION_NAME[s.teamId] ?? s.name) : s.name);
function sortSections(list: DeptSection[]): DeptSection[] {
  const rank = (s: DeptSection) => (SECTION_FIRST.includes(s.teamId) ? SECTION_FIRST.indexOf(s.teamId) : SECTION_FIRST.length);
  return [...list].sort((a, b) => rank(a) - rank(b));
}
export type ReceivedLink = { href: string; label: string; teamId: string; teamName: string };

export type ShellData = {
  /** 관리자 is viewing the site as a department's staff (직원 화면 미리보기). */
  preview: PreviewState;
  /** Departments for the preview picker; empty unless the real user is an admin. */
  previewTeams: PreviewTeam[];
  mode: "work" | "admin";
  user: { name: string; title: string; email: string; ext: string; roleLabel: string; team: string; isAdmin: boolean; teamId: string | null };
  /** Every department section this user may open, by team id. */
  depts: Record<string, DeptSection>;
  /** Sections shown when not on a department page (the user's own department, or every department of their division). */
  homeDepts: string[];
  received: ReceivedLink[];
  adminLinks: NavLink[];
  /** Open requests in my departments (late = 지연 or past due) — the 요청함 count. */
  requests: { open: number; late: number };
  /** My web 알림: unread count and the latest few for the 🔔 menu. */
  notifications: { unread: number; items: Notification[] };
};

/** Common top links with the 요청함 count attached. */
const withCounts = (links: NavLink[], data: ShellData): SideLink[] =>
  links.map((l) => (l.href === "/requests" && data.requests.open ? { ...l, count: data.requests.open, alert: data.requests.late > 0 } : l));

/* ───────── helpers ───────── */

const matches = (pathname: string, href: string) => (href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`));

/** The most specific href that matches the current path. */
function activeHref(pathname: string, hrefs: string[]) {
  return hrefs.filter((h) => matches(pathname, h)).sort((a, b) => b.length - a.length)[0];
}

/** Department whose pages we're on (longest matching department root). */
function currentDept(pathname: string, depts: Record<string, DeptSection>) {
  return Object.values(depts)
    .map((d) => ({ d, root: d.links[1]?.href ?? "" })) // links[0] = 공유용, links[1] = main screen
    .filter(({ root }) => root && matches(pathname, root))
    .sort((a, b) => b.root.length - a.root.length)[0]?.d;
}

/* Sidebar 접기 state, remembered in localStorage. useSyncExternalStore keeps server and client renders consistent. */
const COLLAPSE_KEY = "sidebar-collapsed";
const collapseListeners = new Set<() => void>();
const subscribeCollapse = (cb: () => void) => {
  collapseListeners.add(cb);
  return () => collapseListeners.delete(cb);
};
const getCollapsed = () => localStorage.getItem(COLLAPSE_KEY) === "1";
const setCollapsed = (v: boolean) => {
  localStorage.setItem(COLLAPSE_KEY, v ? "1" : "0");
  collapseListeners.forEach((cb) => cb());
};
const useCollapsed = () => useSyncExternalStore(subscribeCollapse, getCollapsed, () => false);

/* ───────── sidebar ───────── */

/** One of the four common links at the bottom of the sidebar: icon over a short label. */
function BottomTile({ link, active }: { link: SideLink; active: boolean }) {
  return (
    <Link
      href={link.href}
      aria-current={active ? "page" : undefined}
      title={link.label}
      className={`flex flex-col items-center gap-1 rounded-lg px-0.5 py-1.5 text-center text-[11px] leading-tight transition-colors ${
        active ? "bg-side-active font-semibold text-side-active-ink" : "text-side-ink hover:bg-side-hover hover:text-side-strong"
      }`}
    >
      <Icon name={link.icon} className="size-4" />
      <span className="w-full break-keep">{link.label}</span>
    </Link>
  );
}

function SideItem({ link, active, dot, collapsed }: { link: SideLink; active: boolean; dot?: string; collapsed: boolean }) {
  return (
    <Link
      href={link.href}
      aria-current={active ? "page" : undefined}
      title={collapsed ? link.label : undefined}
      className={`relative flex items-center gap-2.5 rounded-lg py-1.5 text-[13px] transition-colors ${collapsed ? "justify-center px-0" : "px-2.5"} ${
        active ? "bg-side-active font-semibold text-side-active-ink" : "text-side-ink hover:bg-side-hover hover:text-side-strong"
      }`}
    >
      {dot ? (
        <span aria-hidden className={`size-2 shrink-0 rounded-full ${dot} ${collapsed ? "size-2.5" : "ml-1"}`} />
      ) : (
        <Icon name={link.icon} className={collapsed ? undefined : "size-4"} />
      )}
      <span className={collapsed ? "sr-only" : "min-w-0 flex-1 truncate"}>{link.label}</span>
      {link.count !== undefined &&
        (collapsed ? (
          <span aria-hidden className={`absolute top-1 right-1.5 size-1.5 rounded-full ${link.alert ? "bg-admin-500" : "bg-brand-400"}`} />
        ) : link.alert ? (
          <span title="기한 지난 요청이 있습니다" className="min-w-5 rounded-full bg-admin-500 px-1.5 text-center text-[11px] leading-5 font-bold text-white tabular-nums">
            {link.count}
          </span>
        ) : (
          <span className={`text-xs tabular-nums ${active ? "text-side-active-ink" : "text-side-muted"}`}>{link.count}</span>
        ))}
    </Link>
  );
}

function SectionTitle({ children, collapsed }: { children: React.ReactNode; collapsed: boolean }) {
  return collapsed ? (
    <div className="mx-3 mt-4 mb-2 border-t border-side-line">
      <span className="sr-only">{children}</span>
    </div>
  ) : (
    <p className="mt-4 mb-1 px-2.5 text-[11px] font-medium text-side-muted">{children}</p>
  );
}

/**
 * 관리자만: 일반 화면 ↔ 관리자 모드 (/admin) 두 칸 스위치. 지금 있는 쪽이 하얗게 떠 보인다.
 * Two links, not a client toggle: the mode is the URL (관리자 모드 = /admin), so back/forward and new tabs agree.
 */
function ModeToggle({ admin }: { admin: boolean }) {
  const box = admin ? "bg-white/15 ring-white/30" : "bg-sunk ring-line";
  const seg = (on: boolean) =>
    `flex h-7 items-center gap-1.5 rounded-md px-2 text-xs font-semibold transition-colors ${
      on
        ? admin
          ? "bg-white text-admin-600 shadow-sm"
          : "bg-surface text-ink shadow-sm"
        : admin
          ? "text-white/80 hover:text-white"
          : "text-ink-soft hover:text-ink"
    }`;
  return (
    <nav aria-label="화면 전환" className={`hidden items-center gap-0.5 rounded-lg p-0.5 ring-1 sm:flex ${box}`}>
      <Link href="/" aria-current={admin ? undefined : "page"} title="일반 화면" className={seg(!admin)}>
        <Icon name="home" className="size-4" />
        <span className="hidden lg:inline">일반</span>
      </Link>
      <Link href="/admin" aria-current={admin ? "page" : undefined} title="관리자 모드" className={seg(admin)}>
        <Icon name="shield" className="size-4" />
        <span className="hidden lg:inline">관리자</span>
      </Link>
    </nav>
  );
}

/** Square icon button in the top bar (☰, light/dark, 🔔). Frame colours, so it also works on the admin red. */
const iconButton =
  "grid size-9 shrink-0 place-items-center rounded-lg text-side-ink transition-colors hover:bg-side-hover hover:text-side-strong";

/** Light/dark switch. The current theme is the .dark class on <html>; CSS picks the icon, so no state. */
function ThemeToggle() {
  const toggle = () => {
    const dark = document.documentElement.classList.toggle("dark");
    localStorage.setItem("theme", dark ? "dark" : "light");
  };
  return (
    <button type="button" onClick={toggle} aria-label="밝은 화면 / 어두운 화면 전환" title="밝은 화면 / 어두운 화면" className={iconButton}>
      <Icon name="moon" className="size-4 dark:hidden" />
      <Icon name="sun" className="hidden size-4 dark:block" />
    </button>
  );
}

/*
 * Frame (2026-12-09): one full-width top bar — ☰ + logo on the left, search in the middle, 🌙 · 🔔 · profile on the right.
 * Below it the sidebar (menu only) and the content panel. The logo lives in the top bar, so it never depends on the sidebar.
 * ☰ on desktop: sidebar ↔ narrow icon rail. On phones: opens the sidebar as a drawer.
 */
const isDesktop = () => window.matchMedia("(min-width: 768px)").matches;

function MenuButton({ collapsed, onOpenDrawer }: { collapsed: boolean; onOpenDrawer: () => void }) {
  const label = collapsed ? "사이드바 열기" : "사이드바 접기";
  return (
    <button
      type="button"
      onClick={() => (isDesktop() ? setCollapsed(!collapsed) : onOpenDrawer())}
      aria-label={label}
      title={label}
      className={iconButton}
    >
      <Icon name="menu" className="size-5" />
    </button>
  );
}

/** Company logo: black letters on light, white on dark and on the admin red. */
function Logo({ admin }: { admin: boolean }) {
  return (
    <Link href="/" aria-label="VISION OS 홈" className="flex shrink-0 items-center gap-2 rounded-lg px-1 py-1">
      {admin ? (
        <Image src="/logo_white.svg" alt="" width={121} height={24} unoptimized className="block h-6 w-auto" />
      ) : (
        <>
          <Image src="/logo_black.svg" alt="" width={121} height={24} unoptimized className="block h-6 w-auto dark:hidden" />
          <Image src="/logo_white.svg" alt="" width={121} height={24} unoptimized className="hidden h-6 w-auto dark:block" />
        </>
      )}
      <span className="hidden pt-0.5 text-[13px] font-bold tracking-wide text-side-muted sm:inline">OS</span>
    </Link>
  );
}

function Sidebar({
  data,
  pathname,
  collapsed = false,
  onNavigate,
}: {
  data: ShellData;
  pathname: string;
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  const admin = data.mode === "admin";
  const dept = currentDept(pathname, data.depts);
  // On a department page: that department's menu. Otherwise: your own department(s) — or, in
  // 관리자 모드 and for admins with no team of their own, a list of every department.
  const allDepts = admin || (data.user.isAdmin && !data.homeDepts.length);
  // On a page of a division (영업본부 or one of its teams): every department of that division, as folding groups.
  const group = dept?.division ? Object.values(data.depts).filter((d) => d.division === dept.division) : [];
  const sections = sortSections(
    dept ? (group.length > 1 ? group : [dept]) : allDepts ? [] : data.homeDepts.map((id) => data.depts[id]).filter(Boolean),
  );
  // The group that starts open: the department we're on, else the user's own team.
  const openTeam = sections.some((s) => s.teamId === dept?.teamId) ? dept!.teamId : (sections.find((s) => s.teamId === data.user.teamId) ?? sections[0])?.teamId;
  const divisionTop = sections.length > 1 && sections[0].division ? DIVISION_DASHBOARD[sections[0].division] : undefined;
  const dashboard = divisionTop?.link;
  // Only departments that have a screen (자회사 have none yet, just 공유용).
  const deptList = allDepts && !dept ? Object.values(data.depts).filter((d) => d.links[1]) : [];
  const adminSection = admin ? data.adminLinks : [];
  const bottom = bottomLinks(data.user.isAdmin);

  const topLinks: SideLink[] = withCounts(commonTop(data.user.isAdmin), data);
  const all = [
    ...topLinks,
    ...adminSection,
    ...(dashboard ? [dashboard] : []),
    ...sections.flatMap((s) => s.links),
    ...deptList.map((d) => d.links[1]),
    ...(admin ? [] : data.received),
    ...bottom,
  ].map((l) => l.href);
  const active = activeHref(pathname, all);

  return (
    // Clicking any link inside closes the mobile drawer.
    <div className="flex h-full flex-col" onClick={(e) => (e.target as HTMLElement).closest("a") && onNavigate?.()}>
      <nav aria-label="주 메뉴" className="flex-1 overflow-y-auto px-2 pt-2 pb-4">
        <ul className="flex flex-col gap-0.5">
          {topLinks.map((l) => (
            <li key={l.href}>
              <SideItem link={l} active={l.href === active} collapsed={collapsed} />
            </li>
          ))}
        </ul>

        {admin && (
          <>
            <SectionTitle collapsed={collapsed}>관리</SectionTitle>
            <ul className="flex flex-col gap-0.5">
              {adminSection.map((l) => (
                <li key={l.href}>
                  <SideItem link={l} active={l.href === active} collapsed={collapsed} />
                </li>
              ))}
            </ul>
          </>
        )}

        {deptList.length > 0 && (
          <>
            <SectionTitle collapsed={collapsed}>부서</SectionTitle>
            <ul className="flex flex-col gap-0.5">
              {deptList.map((d) => (
                <li key={d.teamId}>
                  <SideItem
                    link={{ ...d.links[1], label: d.name }}
                    active={d.links[1].href === active}
                    dot={TEAM_DOT[d.teamId] ?? "bg-gray-400"}
                    collapsed={collapsed}
                  />
                </li>
              ))}
            </ul>
          </>
        )}

        {divisionTop && dashboard && (
          <>
          <div className="mt-4 mb-1 flex items-center gap-2 px-2.5" role="separator" aria-label={divisionTop.title}>
            {!collapsed && <span className="text-[11px] font-semibold tracking-wide text-side-muted">{divisionTop.title}</span>}
            <span className="flex-1 border-t border-side-line" />
          </div>
          <ul className="flex flex-col gap-0.5">
            <li>
              <SideItem link={dashboard} active={dashboard.href === active} collapsed={collapsed} />
            </li>
          </ul>
          </>
        )}

        {sections.length > 1 && !collapsed
          ? sections.map((s) => (
              // A division's departments fold: the open one shows its menu, the others just their name.
              <details key={s.teamId} open={s.teamId === openTeam} className="group/sec">
                <summary className="mt-3 mb-1 flex cursor-pointer list-none items-center gap-1.5 rounded-md px-2.5 py-0.5 text-[12px] font-medium text-side-muted hover:bg-white/5 [&::-webkit-details-marker]:hidden">
                  <Icon name="chevron" className="size-3 shrink-0 transition-transform group-open/sec:rotate-90" />
                  <span aria-hidden className={`size-2 shrink-0 rounded-full ${TEAM_DOT[s.teamId] ?? "bg-gray-400"}`} />
                  <span className="truncate">{sectionName(s, true)}</span>
                </summary>
                <ul className="flex flex-col gap-0.5">
                  {s.links.map((l) => (
                    <li key={l.href}>
                      <SideItem link={l} active={l.href === active} collapsed={collapsed} />
                    </li>
                  ))}
                </ul>
              </details>
            ))
          : // Icon rail (or a single department): only the open department's menu, flat.
            sections
              .filter((s) => sections.length === 1 || s.teamId === openTeam)
              .map((s) => (
                <div key={s.teamId}>
                  <SectionTitle collapsed={collapsed}>{sectionName(s, sections.length > 1)}</SectionTitle>
                  <ul className="flex flex-col gap-0.5">
                    {s.links.map((l) => (
                      <li key={l.href}>
                        <SideItem link={l} active={l.href === active} collapsed={collapsed} />
                      </li>
                    ))}
                  </ul>
                </div>
              ))}

        {data.mode === "work" && (
          <>
            <SectionTitle collapsed={collapsed}>공유 받은 화면 (읽기 전용)</SectionTitle>
            {data.received.length ? (
              <ul className="flex flex-col gap-0.5">
                {data.received.map((r) => (
                  <li key={r.href}>
                    <SideItem
                      link={{ href: r.href, label: collapsed ? `${r.label} · ${r.teamName}` : r.label, icon: "eye" }}
                      active={r.href === active}
                      dot={TEAM_DOT[r.teamId] ?? "bg-gray-400"}
                      collapsed={collapsed}
                    />
                    {!collapsed && <span className="sr-only">· {r.teamName}</span>}
                  </li>
                ))}
              </ul>
            ) : (
              !collapsed && <p className="px-3 text-xs text-side-muted">아직 공유 받은 화면이 없습니다.</p>
            )}
          </>
        )}
      </nav>

      {/* 아래 공통 메뉴: 메뉴 트리·업무 흐름도·조직도·비상연락망은 한 줄 4칸, 관리자 전용(메뉴 점검)은 그 아래 줄 */}
      {bottom.length > 0 && (
        <div className="border-t border-side-line px-2 py-2">
          <ul className={collapsed ? "flex flex-col gap-0.5" : "grid grid-cols-4 gap-1"}>
            {bottom
              .filter((l) => collapsed || !l.adminOnly)
              .map((l) => (
                <li key={l.href}>
                  {collapsed ? <SideItem link={l} active={l.href === active} collapsed /> : <BottomTile link={l} active={l.href === active} />}
                </li>
              ))}
          </ul>
          {!collapsed &&
            bottom
              .filter((l) => l.adminOnly)
              .map((l) => (
                <div key={l.href} className="mt-1">
                  <SideItem link={l} active={l.href === active} collapsed={false} />
                </div>
              ))}
        </div>
      )}
    </div>
  );
}

/* ───────── top bar ───────── */

/** Menu search (screens for now; documents and server files come with the API). */
function SearchBox({ links }: { links: { href: string; label: string; group: string; icon: IconName }[] }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        ref.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const results = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return [];
    return links.filter((l) => `${l.label} ${l.group}`.toLowerCase().includes(needle)).slice(0, 8);
  }, [q, links]);

  const go = (href: string) => {
    setQ("");
    setOpen(false);
    ref.current?.blur();
    router.push(href);
  };

  return (
    // Small grey pill beside 🌙; widens while typing. Ctrl K focuses it.
    <div className="relative hidden w-52 transition-[width] duration-200 focus-within:w-80 sm:block">
      <label className="flex h-9 items-center gap-2 rounded-lg bg-sunk px-3 ring-brand-500/30 focus-within:bg-surface focus-within:ring-2">
        <Icon name="search" className="size-4 text-ink-soft" />
        <span className="sr-only">검색</span>
        <input
          ref={ref}
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && results[0]) go(results[0].href);
            if (e.key === "Escape") ref.current?.blur();
          }}
          placeholder="화면 찾기"
          role="combobox"
          aria-expanded={open && results.length > 0}
          aria-controls="search-results"
          className="h-full min-w-0 flex-1 bg-transparent text-[13px] text-ink outline-none placeholder:text-ink-soft"
        />
        <kbd className="rounded border border-line px-1 font-mono text-[10px] text-ink-soft">Ctrl K</kbd>
      </label>
      {open && q.trim() && (
        <ul
          id="search-results"
          role="listbox"
          className="absolute inset-x-0 top-full z-40 mt-1.5 overflow-hidden rounded-xl border border-line bg-surface py-1 shadow-lg"
        >
          {results.length ? (
            results.map((r) => (
              <li key={r.href} role="option" aria-selected={false}>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => go(r.href)}
                  className="flex w-full items-center gap-3 px-3.5 py-2 text-left text-sm hover:bg-sunk"
                >
                  <Icon name={r.icon} className="size-4 text-ink-soft" />
                  <span className="flex-1 truncate text-ink">{r.label}</span>
                  <span className="text-xs text-ink-soft">{r.group}</span>
                </button>
              </li>
            ))
          ) : (
            <li className="px-3.5 py-2.5 text-sm text-ink-soft">일치하는 화면이 없습니다. (서류 · 서버 자료 검색은 준비 중)</li>
          )}
        </ul>
      )}
    </div>
  );
}

const LEVEL_DOT: Record<Notification["level"], string> = { urgent: "bg-admin-500", check: "bg-brand-400", info: "bg-gray-400" };

function ago(iso: string) {
  const min = Math.round((Date.now() - Date.parse(iso)) / 60_000);
  if (min < 1) return "방금";
  if (min < 60) return `${min}분 전`;
  if (min < 60 * 24) return `${Math.floor(min / 60)}시간 전`;
  return new Date(iso).toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric" });
}

/** 🔔 with a red dot while anything is unread. Opening an item marks it read and goes to its page. */
function Bell({ notifications }: { notifications: ShellData["notifications"] }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const box = useRef<HTMLDivElement>(null);
  const { unread, items } = notifications;

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  const openItem = async (n: Notification) => {
    setOpen(false);
    if (!n.read) await markReadAction(n.id);
    if (n.link) router.push(n.link);
  };

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        aria-label={unread ? `알림 ${unread}건 읽지 않음` : "알림"}
        aria-expanded={open}
        aria-haspopup="true"
        onClick={() => setOpen((v) => !v)}
        className={`relative ${iconButton}`}
      >
        <Icon name="bell" className="size-5" />
        {unread > 0 && <span aria-hidden className="absolute top-1.5 right-1.5 size-2.5 rounded-full bg-admin-500 ring-2 ring-side" />}
      </button>
      {open && (
        <div className="absolute right-0 z-40 mt-2 w-80 overflow-hidden rounded-xl border border-line bg-surface text-sm shadow-lg">
          <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
            <p className="font-semibold text-ink">
              알림{unread > 0 && <span className="ml-1.5 text-xs font-bold text-status-late dark:text-admin-300">{unread}</span>}
            </p>
            {unread > 0 && (
              <button type="button" onClick={() => markReadAction(null)} className="text-xs font-medium text-ink-soft hover:text-ink">
                모두 읽음
              </button>
            )}
          </div>
          {items.length ? (
            <ul className="max-h-96 divide-y divide-line overflow-y-auto">
              {items.map((n) => (
                <li key={n.id}>
                  <button type="button" onClick={() => openItem(n)} className={`flex w-full gap-2.5 px-4 py-3 text-left hover:bg-sunk ${n.read ? "opacity-60" : ""}`}>
                    <span aria-hidden className={`mt-1.5 size-2 shrink-0 rounded-full ${n.read ? "bg-transparent" : LEVEL_DOT[n.level]}`} />
                    <span className="min-w-0 flex-1">
                      <span className={`block break-keep text-ink ${n.read ? "" : "font-semibold"}`}>{n.title}</span>
                      {n.body && <span className="mt-0.5 block truncate text-xs text-ink-soft">{n.body}</span>}
                      <span className="mt-0.5 block text-[11px] text-ink-soft">{ago(n.createdAt)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-4 py-4 text-ink-soft">새 알림이 없습니다.</p>
          )}
          <Link
            href="/requests"
            onClick={() => setOpen(false)}
            className="block border-t border-line px-4 py-2.5 text-center text-xs font-medium text-ink-muted hover:bg-sunk hover:text-ink"
          >
            요청함 열기
          </Link>
        </div>
      )}
    </div>
  );
}

/* ───────── collapsed rail (desktop) ───────── */

/** Rail items after the common top links; beyond this a 「더보기」 opens the full sidebar. */
const RAIL_MAX = 4;

/** Rail tile: icon square + label wrapping to at most 2 lines (no "…" cut-offs). */
const railTile = "grid size-9 place-items-center rounded-xl transition-colors";
const railLabel = "line-clamp-2 w-full px-0.5 text-center text-[10.5px] leading-[1.25] break-keep";

function RailItem({ href, label, icon, active, dot }: { href: string; label: string; icon: IconName; active: boolean; dot?: string }) {
  return (
    <Link href={href} aria-current={active ? "page" : undefined} title={label} className="group flex w-full flex-col items-center gap-0.5 py-1">
      <span className={`relative ${railTile} ${active ? "bg-rail-active text-rail-active-ink shadow-sm" : "text-side-ink group-hover:bg-side-hover group-hover:text-side-strong"}`}>
        <Icon name={icon} className="size-4.5" />
        {dot && <span aria-hidden className={`absolute top-0.5 right-0.5 size-2 rounded-full ring-2 ring-side ${dot}`} />}
      </span>
      <span className={`${railLabel} ${active ? "font-semibold text-rail-label-active" : "text-side-ink"}`}>{label}</span>
    </Link>
  );
}

/** Sidebar closed on desktop: icons with short labels (☰ and the logo are in the top bar); 조직도 at the bottom. */
function Rail({ data, pathname, onOpen }: { data: ShellData; pathname: string; onOpen: () => void }) {
  const dept = currentDept(pathname, data.depts);
  const top = withCounts(commonTop(data.user.isAdmin), data);
  // On a department page: its screens. Otherwise: the main screen of each of your departments (all, for admins).
  const middle: (NavLink & { dot?: string })[] = dept
    ? dept.links.slice(1)
    : (data.mode === "admin" || !data.homeDepts.length ? Object.values(data.depts) : data.homeDepts.map((id) => data.depts[id]).filter(Boolean))
        .filter((d) => d.links[1])
        .map((d) => ({ ...d.links[1], label: d.name, dot: TEAM_DOT[d.teamId] }));
  const shown = middle.slice(0, RAIL_MAX);
  const bottom = bottomLinks(data.user.isAdmin).filter((l) => l.href === "/org" || l.href === "/contacts");
  const active = activeHref(pathname, [...top, ...middle, ...bottom].map((l) => l.href));

  return (
    <div className="flex h-full flex-col items-center pt-2 pb-3">
      <nav aria-label="주 메뉴 (접힘)" className="flex min-h-0 w-full flex-1 flex-col items-center overflow-y-auto px-1 scrollbar-none [&::-webkit-scrollbar]:hidden">
        {top.map((l) => (
          <RailItem
            key={l.href}
            href={l.href}
            label={l.label}
            icon={l.icon}
            active={l.href === active}
            dot={l.count ? (l.alert ? "bg-admin-500" : "bg-brand-400") : undefined}
          />
        ))}
        {shown.length > 0 && <span aria-hidden className="my-1.5 w-8 shrink-0 border-t border-side-line" />}
        {shown.map((l) => (
          <RailItem key={l.href} href={l.href} label={l.label} icon={l.icon} dot={l.dot} active={l.href === active} />
        ))}
        {middle.length > shown.length && (
          <button type="button" onClick={onOpen} title="메뉴 더보기" className="group flex w-full flex-col items-center gap-0.5 py-1">
            <span className={`${railTile} text-side-ink group-hover:bg-side-hover group-hover:text-side-strong`}>
              <Icon name="layers" className="size-4.5" />
            </span>
            <span className={`${railLabel} text-side-ink`}>더보기</span>
          </button>
        )}
      </nav>
      <div className="mt-1 flex w-full shrink-0 flex-col items-center border-t border-side-line px-1 pt-2">
        {bottom.map((l) => (
          <RailItem key={l.href} href={l.href} label={l.label} icon={l.icon} active={l.href === active} />
        ))}
      </div>
    </div>
  );
}

/* ───────── frame ───────── */

export default function ShellFrame({ data, children }: { data: ShellData; children: React.ReactNode }) {
  const pathname = usePathname();
  const [drawer, setDrawer] = useState(false);
  const collapsed = useCollapsed();

  // Close the mobile drawer on Escape.
  useEffect(() => {
    if (!drawer) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setDrawer(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [drawer]);

  const admin = data.mode === "admin";
  // Sidebars stick under the top bar, plus the 미리보기 strip (2.25rem) when it shows.
  const sideBox = data.preview ? "top-23 h-[calc(100vh-5.75rem)]" : "top-14 h-[calc(100vh-3.5rem)]";
  const searchLinks = useMemo(
    () => [
      ...[...commonTop(data.user.isAdmin), ...bottomLinks(data.user.isAdmin)].map((l) => ({ ...l, group: "공통" })),
      ...Object.values(data.depts).flatMap((d) => d.links.map((l) => ({ ...l, group: d.name }))),
      ...data.received.map((r) => ({ href: r.href, label: r.label, icon: "eye" as const, group: `${r.teamName} 공유` })),
      ...(data.user.isAdmin ? data.adminLinks.map((l) => ({ ...l, group: "관리자" })) : []),
    ],
    [data],
  );

  return (
    // The frame (top bar + sidebar) shares one colour (--side: white · dark navy · admin red); content sits in a rounded panel.
    <div className={`min-h-screen bg-side ${admin ? "mode-admin" : ""}`}>
      {data.preview && (
        // Always-visible strip in admin red: you are not seeing your own (admin) site.
        <div className="mode-admin sticky top-0 z-40 flex h-9 items-center gap-3 bg-side px-4 text-xs text-white">
          <Icon name="eye" className="size-4 shrink-0" />
          <p className="min-w-0 flex-1 truncate">
            <b>직원 화면 미리보기</b> · {data.preview.teamName} {data.preview.roleLabel}이(가) 보는 화면입니다
          </p>
          <PreviewPicker teams={data.previewTeams} preview={data.preview} label="다른 부서" />
          <button type="button" onClick={() => stopPreview()} className="rounded-md bg-white px-2.5 py-1 font-bold text-admin-600 hover:bg-admin-50">
            미리보기 끝내기
          </button>
        </div>
      )}
      <header className={`sticky z-30 bg-side ${data.preview ? "top-9" : "top-0"}`}>
        <div className="flex h-14 items-center gap-2 px-3 sm:gap-3 sm:px-4">
          <MenuButton collapsed={collapsed} onOpenDrawer={() => setDrawer(true)} />
          <Logo admin={admin} />
          <div className="flex-1" />
          <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
            {admin && data.previewTeams.length > 0 && (
              <span className="hidden sm:inline">
                <PreviewPicker teams={data.previewTeams} preview={null} />
              </span>
            )}
            {data.user.isAdmin && !data.preview && <ModeToggle admin={admin} />}
            <SearchBox links={searchLinks} />
            <ThemeToggle />
            <Bell notifications={data.notifications} />
            <ProfileMenu {...data.user} mode={data.mode} />
          </div>
        </div>
      </header>

      <div className="flex">
        <aside className={`sticky hidden w-56 shrink-0 ${sideBox} ${collapsed ? "" : "md:block"}`}>
          <Sidebar data={data} pathname={pathname} />
        </aside>
        {collapsed && (
          <aside className={`sticky hidden w-19 shrink-0 md:block ${sideBox}`}>
            <Rail data={data} pathname={pathname} onOpen={() => setCollapsed(false)} />
          </aside>
        )}

        <main className="min-h-[calc(100vh-3.5rem)] min-w-0 flex-1 border-line bg-ground px-4 py-8 sm:px-6 md:min-h-[calc(100vh-4.25rem)] md:border-t md:border-l lg:px-8">
          {children}
        </main>
      </div>

      {drawer && (
        <div className="fixed inset-0 z-50 md:hidden">
          <button type="button" aria-label="메뉴 닫기" className="absolute inset-0 bg-black/50" onClick={() => setDrawer(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-72 flex-col bg-side shadow-xl">
            <div className="flex h-14 shrink-0 items-center gap-2 px-3">
              <button type="button" onClick={() => setDrawer(false)} aria-label="메뉴 닫기" title="메뉴 닫기" className={iconButton}>
                <Icon name="menu" className="size-5" />
              </button>
              <Logo admin={admin} />
            </div>
            <div className="min-h-0 flex-1">
              <Sidebar data={data} pathname={pathname} onNavigate={() => setDrawer(false)} />
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
