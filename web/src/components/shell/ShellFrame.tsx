"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { bottomLinks, TEAM_DOT, topLinks as commonTop, type IconName, type NavLink } from "../../lib/menu";
import ProfileMenu from "../ProfileMenu";
import { Icon } from "./Icon";

export type SideLink = NavLink & { count?: number };
export type DeptSection = { teamId: string; name: string; links: SideLink[] };
export type ReceivedLink = { href: string; label: string; teamId: string; teamName: string };

export type ShellData = {
  mode: "work" | "admin";
  user: { name: string; title: string; email: string; ext: string; roleLabel: string; team: string; isAdmin: boolean };
  /** Every department section this user may open, by team id. */
  depts: Record<string, DeptSection>;
  /** Sections shown when not on a department page (the user's own department). */
  homeDepts: string[];
  received: ReceivedLink[];
  adminLinks: NavLink[];
};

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

function SideItem({ link, active, dot, collapsed }: { link: SideLink; active: boolean; dot?: string; collapsed: boolean }) {
  return (
    <Link
      href={link.href}
      aria-current={active ? "page" : undefined}
      title={collapsed ? link.label : undefined}
      className={`relative flex items-center gap-3 rounded-lg py-2 text-sm transition-colors ${collapsed ? "justify-center px-0" : "px-3"} ${
        active ? "bg-side-active font-semibold text-side-active-ink" : "text-side-ink hover:bg-side-hover hover:text-side-strong"
      }`}
    >
      {dot ? (
        <span aria-hidden className={`size-2 shrink-0 rounded-full ${dot} ${collapsed ? "size-2.5" : "ml-1"}`} />
      ) : (
        <Icon name={link.icon} />
      )}
      <span className={collapsed ? "sr-only" : "min-w-0 flex-1 truncate"}>{link.label}</span>
      {link.count !== undefined &&
        (collapsed ? (
          <span aria-hidden className="absolute top-1 right-1.5 size-1.5 rounded-full bg-brand-400" />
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
    <p className="mt-5 mb-1.5 px-3 text-xs font-medium text-side-muted">{children}</p>
  );
}

const railButton = "rounded-lg border border-side-line p-1.5 text-side-ink hover:bg-side-hover hover:text-side-strong";

/** Light/dark switch. The current theme is the .dark class on <html>; CSS picks the icon, so no state. */
function ThemeToggle() {
  const toggle = () => {
    const dark = document.documentElement.classList.toggle("dark");
    localStorage.setItem("theme", dark ? "dark" : "light");
  };
  return (
    <button type="button" onClick={toggle} aria-label="밝은 화면 / 어두운 화면 전환" title="밝은 화면 / 어두운 화면" className={railButton}>
      <Icon name="moon" className="size-4 dark:hidden" />
      <Icon name="sun" className="hidden size-4 dark:block" />
    </button>
  );
}

/*
 * Sidebar open/close:
 * - open  → a ☰ button at the bottom of the sidebar, beside 조직도, closes it
 * - closed → a narrow icon rail (Rail) stays; its ☰ or 「더보기」 opens the full sidebar again
 * On phones the sidebar is a drawer: ☰ opens it, the panel button inside closes it.
 */
const isDesktop = () => window.matchMedia("(min-width: 768px)").matches;

/** ☰ in the top bar: phones only (on desktop the closed sidebar becomes the icon rail, which has its own ☰). */
function MenuButton({ onOpenDrawer }: { onOpenDrawer: () => void }) {
  return (
    <button
      type="button"
      onClick={() => (isDesktop() ? setCollapsed(false) : onOpenDrawer())}
      aria-label="사이드바 열기"
      title="사이드바 열기"
      className="rounded-lg p-2 text-ink-muted transition-colors hover:bg-sunk hover:text-ink md:hidden"
    >
      <Icon name="menu" className="size-5" />
    </button>
  );
}

function Sidebar({
  data,
  pathname,
  collapsed = false,
  onNavigate,
  onClose,
}: {
  data: ShellData;
  pathname: string;
  collapsed?: boolean;
  onNavigate?: () => void;
  /** Closes the sidebar (desktop) or the drawer (phone). */
  onClose: () => void;
}) {
  const admin = data.mode === "admin";
  const dept = currentDept(pathname, data.depts);
  // On a department page: that department's menu. Otherwise: your own department(s) — or, in
  // 관리자 모드, a list of every department (컬러 시스템 · 관리자 미리보기).
  const sections = dept ? [dept] : admin ? [] : data.homeDepts.map((id) => data.depts[id]).filter(Boolean);
  const deptList = admin && !dept ? Object.values(data.depts) : [];
  const adminSection = admin ? data.adminLinks : [];
  const bottom = bottomLinks(data.user.isAdmin);

  const topLinks: SideLink[] = commonTop(data.user.isAdmin);
  const all = [
    ...topLinks,
    ...adminSection,
    ...sections.flatMap((s) => s.links),
    ...deptList.map((d) => d.links[1]),
    ...(admin ? [] : data.received),
    ...bottom,
  ].map((l) => l.href);
  const active = activeHref(pathname, all);

  return (
    // Clicking any link inside closes the mobile drawer.
    <div className="flex h-full flex-col" onClick={(e) => (e.target as HTMLElement).closest("a") && onNavigate?.()}>
      <div className={`flex gap-2 pt-5 pb-4 ${collapsed ? "flex-col items-center px-2" : "items-center px-4"}`}>
        <Link
          href="/"
          title={collapsed ? "VISION OS" : undefined}
          className={`flex min-w-0 items-center gap-2.5 ${collapsed ? "" : "flex-1"}`}
        >
          <span
            className={`flex size-8 shrink-0 items-center justify-center rounded-lg text-sm font-bold ${
              data.mode === "admin" ? "bg-white text-admin-500" : "bg-brand-700 text-white"
            }`}
          >
            V
          </span>
          {!collapsed && (
            <span className="min-w-0 leading-tight">
              <span className="block text-sm font-bold tracking-wide text-side-strong">VISION OS</span>
              <span className="block truncate text-[11px] text-side-muted">비전정보통신</span>
            </span>
          )}
        </Link>
        <div className={`flex gap-1.5 ${collapsed ? "flex-col" : ""}`}>
          <ThemeToggle />
        </div>
      </div>

      <nav aria-label="주 메뉴" className="flex-1 overflow-y-auto px-2 pb-4">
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

        {sections.map((s) => (
          <div key={s.teamId}>
            <SectionTitle collapsed={collapsed}>{s.name}</SectionTitle>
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

      {/* 아래 공통 메뉴. 사이드바 접기(☰)는 조직도 줄 오른쪽 (조직도가 없으면 마지막 줄). */}
      <ul className="flex flex-col gap-0.5 border-t border-side-line px-2 py-3">
        {bottom.map((l, i) => {
          const withClose = l.href === "/org" || (!bottom.some((b) => b.href === "/org") && i === bottom.length - 1);
          return (
            <li key={l.href} className={withClose ? "flex items-center gap-1" : undefined}>
              <div className={withClose ? "min-w-0 flex-1" : undefined}>
                <SideItem link={l} active={l.href === active} collapsed={collapsed} />
              </div>
              {withClose && <CloseButton onClose={onClose} />}
            </li>
          );
        })}
        {!bottom.length && (
          <li className="flex justify-end">
            <CloseButton onClose={onClose} />
          </li>
        )}
      </ul>
    </div>
  );
}

/** 사이드바 접기 — 열린 사이드바 아래쪽, 조직도 옆. 접으면 아이콘 레일(Rail)이 남는다. */
function CloseButton({ onClose }: { onClose: () => void }) {
  return (
    <button
      type="button"
      onClick={onClose}
      aria-label="사이드바 접기"
      title="사이드바 접기"
      className="grid size-9 shrink-0 place-items-center rounded-lg text-side-ink transition-colors hover:bg-brand-100 hover:text-brand-700 dark:hover:bg-brand-900/40 dark:hover:text-brand-200"
    >
      <Icon name="menu" className="size-5" />
    </button>
  );
}

/* ───────── top bar ───────── */

/** Page tabs. `otherHrefs` are sibling pages that aren't tabs (e.g. 공유용), so they don't light up a parent tab. */
function Tabs({ links, otherHrefs = [], pathname }: { links: NavLink[]; otherHrefs?: string[]; pathname: string }) {
  const active = activeHref(pathname, [...links.map((l) => l.href), ...otherHrefs]);
  if (!links.length) return <div className="flex-1" />;
  return (
    <nav aria-label="페이지 탭" className="flex h-full min-w-0 flex-1 items-stretch gap-1 overflow-x-auto">
      {links.map((l) => {
        const on = l.href === active;
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={on ? "page" : undefined}
            className={`flex shrink-0 items-center border-b-[3px] px-3 text-[15px] transition-colors ${
              on
                ? "border-accent font-bold text-ink"
                : "border-transparent text-ink-muted hover:text-ink dark:hover:text-white"
            }`}
          >
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}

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
    <div className="relative hidden w-full max-w-md sm:block">
      <label className="flex h-11 items-center gap-2.5 rounded-xl border border-line-strong bg-surface px-3.5 focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-500/20">
        <Icon name="search" className="size-4.5 text-ink-soft" />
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
          placeholder="화면 · 서류 · 자료 검색…"
          role="combobox"
          aria-expanded={open && results.length > 0}
          aria-controls="search-results"
          className="h-full min-w-0 flex-1 bg-transparent text-[15px] text-ink outline-none placeholder:text-gray-400"
        />
        <kbd className="rounded-md border border-line-strong px-1.5 py-0.5 font-mono text-[11px] text-ink-soft">Ctrl K</kbd>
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

function Bell() {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button
        type="button"
        aria-label="알림"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        className="rounded-lg p-2 text-ink-muted hover:bg-sunk"
      >
        <Icon name="bell" className="size-5" />
      </button>
      {open && (
        <div className="absolute right-0 z-40 mt-2 w-72 rounded-xl border border-line bg-surface p-4 text-sm shadow-lg">
          <p className="font-semibold text-ink">알림</p>
          <p className="mt-2 text-ink-soft">새 알림이 없습니다.</p>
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
      <span className={`relative ${railTile} ${active ? "bg-brand-600 text-white shadow-sm" : "text-side-ink group-hover:bg-side-hover group-hover:text-side-strong"}`}>
        <Icon name={icon} className="size-4.5" />
        {dot && <span aria-hidden className={`absolute top-0.5 right-0.5 size-2 rounded-full ring-2 ring-side ${dot}`} />}
      </span>
      <span className={`${railLabel} ${active ? "font-semibold text-brand-700 dark:text-brand-300" : "text-side-ink"}`}>{label}</span>
    </Link>
  );
}

/** Sidebar closed on desktop: a narrow column of icons with short labels, ☰ and 조직도 at the bottom. */
function Rail({ data, pathname, onOpen }: { data: ShellData; pathname: string; onOpen: () => void }) {
  const dept = currentDept(pathname, data.depts);
  const top = commonTop(data.user.isAdmin);
  // On a department page: its screens. Otherwise: the main screen of each of your departments (all, for admins).
  const middle: (NavLink & { dot?: string })[] = dept
    ? dept.links.slice(1)
    : (data.mode === "admin" || !data.homeDepts.length ? Object.values(data.depts) : data.homeDepts.map((id) => data.depts[id]).filter(Boolean))
        .filter((d) => d.links[1])
        .map((d) => ({ ...d.links[1], label: d.name, dot: TEAM_DOT[d.teamId] }));
  const shown = middle.slice(0, RAIL_MAX);
  const org = bottomLinks(data.user.isAdmin).find((l) => l.href === "/org");
  const active = activeHref(pathname, [...top, ...middle, ...(org ? [org] : [])].map((l) => l.href));

  return (
    <div className="flex h-full flex-col items-center py-3">
      <Link href="/" title="VISION OS 홈" className="mb-2">
        <span className={`grid size-8 place-items-center rounded-lg text-sm font-bold ${data.mode === "admin" ? "bg-white text-admin-500" : "bg-brand-700 text-white"}`}>
          V
        </span>
      </Link>
      <nav aria-label="주 메뉴 (접힘)" className="flex min-h-0 w-full flex-1 flex-col items-center overflow-y-auto px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {top.map((l) => (
          <RailItem key={l.href} href={l.href} label={l.label} icon={l.icon} active={l.href === active} />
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
        <button type="button" onClick={onOpen} aria-label="사이드바 열기" title="사이드바 열기" className={`${railTile} text-side-ink hover:bg-side-hover hover:text-side-strong`}>
          <Icon name="menu" className="size-4.5" />
        </button>
        {org && <RailItem href={org.href} label={org.label} icon={org.icon} active={org.href === active} />}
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

  const bottom = bottomLinks(data.user.isAdmin);
  const dept = currentDept(pathname, data.depts);
  const tabs: NavLink[] =
    data.mode === "admin" && matches(pathname, "/admin")
      ? data.adminLinks
      : dept
        ? dept.links.slice(1) // the department's screens (공유용 stays in the sidebar)
        : bottom.some((l) => matches(pathname, l.href))
          ? bottom
          : pathname.startsWith("/shared/")
            ? []
            : commonTop(data.user.isAdmin);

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
    <div className={`flex min-h-screen ${data.mode === "admin" ? "mode-admin" : ""}`}>
      <aside className={`sticky top-0 hidden h-screen w-64 shrink-0 border-r border-side-line bg-side ${collapsed ? "" : "md:block"}`}>
        <Sidebar data={data} pathname={pathname} onClose={() => setCollapsed(true)} />
      </aside>
      {collapsed && (
        <aside className="sticky top-0 hidden h-screen w-19 shrink-0 border-r border-side-line bg-side md:block">
          <Rail data={data} pathname={pathname} onOpen={() => setCollapsed(false)} />
        </aside>
      )}

      {drawer && (
        <div className="fixed inset-0 z-50 md:hidden">
          <button type="button" aria-label="메뉴 닫기" className="absolute inset-0 bg-black/50" onClick={() => setDrawer(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 bg-side shadow-xl">
            <Sidebar data={data} pathname={pathname} onNavigate={() => setDrawer(false)} onClose={() => setDrawer(false)} />
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col bg-ground">
        <header className="sticky top-0 z-30 border-b border-line bg-surface">
          <div className="flex h-16 items-center gap-4 pr-4 pl-3 sm:pr-6">
            <MenuButton onOpenDrawer={() => setDrawer(true)} />
            <Tabs links={tabs} otherHrefs={dept ? [dept.links[0].href] : []} pathname={pathname} />
            <SearchBox links={searchLinks} />
            <div className="flex shrink-0 items-center gap-2">
              {data.mode === "admin" && (
                <span className="hidden rounded-md bg-admin-500 px-2.5 py-1 text-xs font-bold text-white sm:inline">관리자 모드</span>
              )}
              <Bell />
              <ProfileMenu {...data.user} mode={data.mode} />
            </div>
          </div>
        </header>
        <main className="min-w-0 flex-1 px-4 py-8 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
