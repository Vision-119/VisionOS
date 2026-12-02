import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getSession } from "../../lib/auth";
import { ADMIN_LINKS, homeDeptIds, screenHref, screensOf, sharedViewHref, shareHref, teamName } from "../../lib/menu";
import { childTeams, getTeam, ORG, ROLE_LABEL, teamPath } from "../../lib/org";
import { canViewTeam, isAdmin } from "../../lib/permissions";
import { receivedShares, shareState } from "../../lib/sharing";
import type { User } from "../../types";
import ShellFrame, { type DeptSection, type ShellData } from "./ShellFrame";

export type ShellMode = "work" | "admin";

/** Sidebar section for one department: its screens + 공유용 (with how many screens it shares). */
function deptSection(teamId: string): DeptSection {
  const screens = screensOf(teamId);
  const sharedCount = screens.filter((s) => s.shareable && shareState(teamId, s.key).targets.length).length;
  return {
    teamId,
    name: teamName(teamId),
    links: [
      { href: shareHref(teamId), label: "공유용", icon: "share", count: sharedCount || undefined },
      ...screens.map((s) => ({ href: screenHref(teamId, s.key), label: s.label, icon: s.icon })),
    ],
  };
}

/** Departments whose pages this user may open (same rule as DeptShell). */
function viewableDepts(user: User) {
  return ORG.filter((t) => {
    if (childTeams(t.id).length) {
      return isAdmin(user) || user.teamId === t.id || getTeam(user.teamId)?.parentId === t.id;
    }
    return canViewTeam(user, t.id);
  }).map((t) => t.id);
}

/**
 * 관리자 모드 = "권한이 큰 상태" → red frame. Always on under /admin, and on every page for admins
 * with no team (e.g. 시스템 관리자, 대표이사): they have no "내 업무" of their own.
 */
const effectiveMode = (user: User, mode: ShellMode): ShellMode => (mode === "admin" || (isAdmin(user) && !user.teamId) ? "admin" : "work");

function buildShellData(user: User, mode: ShellMode): ShellData {
  const viewable = viewableDepts(user);
  return {
    mode: effectiveMode(user, mode),
    user: {
      name: user.name,
      title: user.title,
      email: user.email,
      ext: user.ext,
      roleLabel: ROLE_LABEL[user.role],
      team: teamPath(user.teamId),
      isAdmin: isAdmin(user),
    },
    depts: Object.fromEntries(viewable.map((id) => [id, deptSection(id)])),
    homeDepts: homeDeptIds(user).filter((id) => viewable.includes(id)),
    received: receivedShares(user).map((s) => ({
      href: sharedViewHref(s.teamId, s.screenKey),
      label: s.label,
      teamId: s.teamId,
      teamName: teamName(s.teamId),
    })),
    adminLinks: isAdmin(user) ? ADMIN_LINKS : [],
  };
}

async function Shell({ mode, children }: { mode: ShellMode; children: React.ReactNode }) {
  const user = await getSession();
  if (!user) redirect("/login");
  return <ShellFrame data={buildShellData(user, mode)}>{children}</ShellFrame>;
}

/** Static outline shown while the session loads (keeps the layout from jumping). */
function ShellSkeleton() {
  return (
    <div className="flex min-h-screen">
      <aside className="hidden w-64 shrink-0 bg-side md:block" />
      <div className="flex-1 bg-ground">
        <div className="h-16 border-b border-line bg-surface" />
      </div>
    </div>
  );
}

/** App frame for every signed-in page: department-aware sidebar + top bar. */
export default function AppShell({ mode, children }: { mode: ShellMode; children: React.ReactNode }) {
  return (
    <Suspense fallback={<ShellSkeleton />}>
      <Shell mode={mode}>{children}</Shell>
    </Suspense>
  );
}
