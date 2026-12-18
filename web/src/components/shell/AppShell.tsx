import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getPreview, getRealSession, getSession } from "../../lib/auth";
import { ADMIN_LINKS, homeDeptIds, screenHref, screensOf, sharedViewHref, shareHref, teamName } from "../../lib/menu";
import { childTeams, getTeam, ORG, roleLabelIn, teamPath } from "../../lib/org";
import { canOpenTeamPages, isAdmin } from "../../lib/permissions";
import { notificationsFor, requestCounts } from "../../lib/repo/requests";
import { receivingTeams } from "../../lib/requests";
import { isUuid } from "../../lib/repo/users";
import { receivedShares, shareState } from "../../lib/sharing";
import type { User } from "../../types";
import ShellFrame, { type DeptSection, type ShellData } from "./ShellFrame";

export type ShellMode = "work" | "admin";

/** Sidebar section for one department: its screens + 공유용 (with how many screens it shares). */
function deptSection(teamId: string): DeptSection {
  const screens = screensOf(teamId);
  const sharedCount = screens.filter((s) => s.shareable && shareState(teamId, s.key).targets.length).length;
  const team = getTeam(teamId);
  return {
    teamId,
    name: teamName(teamId),
    // The division this department belongs to (itself for a division like 영업본부): the sidebar groups by it.
    division: team?.parentId ?? (childTeams(teamId).length ? teamId : undefined),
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
    return canOpenTeamPages(user, t.id);
  }).map((t) => t.id);
}

/**
 * Sidebar sections on the home screen: someone in a division (영업본부 or one of its teams) gets every
 * department of that division they may open, as folding groups; everyone else their own department.
 */
function homeSections(user: User, viewable: string[]): string[] {
  const team = getTeam(user.teamId);
  if (!team) return [];
  const division = team.parentId ?? (childTeams(team.id).length ? team.id : undefined);
  const ids = division ? [division, ...childTeams(division).map((t) => t.id)] : homeDeptIds(user);
  return ids.filter((id) => viewable.includes(id) && screensOf(id).length > 0);
}

/**
 * 관리자 모드 = "권한이 큰 상태" → red frame, only under /admin. Everywhere else admins get the
 * normal (work) frame and switch with the 「관리자 모드」 button in the top bar.
 */

/** Every department, divisions first then their teams, for the 직원 화면 미리보기 picker. */
const previewTeams = () =>
  ORG.filter((t) => !t.parentId).flatMap((t) => {
    const kids = childTeams(t.id);
    // 임원실·자회사: one button (임원 / 직원) instead of 팀원·팀장.
    const single = t.noRoles ? "임원" : t.subsidiary ? "직원" : undefined;
    return [
      { id: t.id, name: t.name, division: kids.length > 0, single },
      ...kids.map((k) => ({ id: k.id, name: k.name, parent: t.name, division: false })),
    ];
  });

/**
 * 요청함 count (requests open in my departments; every department for an admin with none) and my
 * unread 알림. The shell must still draw when the database is down, so failures give empty values.
 */
async function liveCounts(user: User, real: User): Promise<Pick<ShellData, "requests" | "notifications">> {
  const teams = receivingTeams(user);
  const [requests, notifications] = await Promise.all([
    requestCounts(teams.length || !isAdmin(user) ? teams : null).catch((e) => {
      console.error("[shell] request counts failed", (e as Error)?.message);
      return { open: 0, late: 0 };
    }),
    // 알림 belong to the real person, also during a 미리보기.
    isUuid(real.id)
      ? notificationsFor(real.id).catch((e) => {
          console.error("[shell] notifications failed", (e as Error)?.message);
          return { unread: 0, items: [] };
        })
      : { unread: 0, items: [] },
  ]);
  return { requests, notifications };
}

function buildShellData(
  user: User,
  mode: ShellMode,
  realAdmin: boolean,
  preview: ShellData["preview"],
  live: Pick<ShellData, "requests" | "notifications">,
): ShellData {
  const viewable = viewableDepts(user);
  // A team with no screens (자회사) gets no sidebar section — they see the common menu only.
  const homeDepts = homeSections(user, viewable);
  return {
    preview,
    previewTeams: realAdmin ? previewTeams() : [],
    mode,
    user: {
      name: user.name,
      title: user.title,
      email: user.email,
      ext: user.ext,
      roleLabel: roleLabelIn(user.teamId, user.role),
      team: teamPath(user.teamId),
      isAdmin: isAdmin(user),
      teamId: user.teamId ?? null,
    },
    // Teams without screens (자회사) have no pages to list: leave them out of the sidebar data.
    depts: Object.fromEntries(
      viewable.filter((id) => screensOf(id).length > 0).map((id) => [id, deptSection(id)]),
    ),
    homeDepts,
    received: receivedShares(user).map((s) => ({
      href: sharedViewHref(s.teamId, s.screenKey),
      label: s.label,
      teamId: s.teamId,
      teamName: teamName(s.teamId),
    })),
    adminLinks: isAdmin(user) ? ADMIN_LINKS : [],
    ...live,
  };
}

async function Shell({ mode, children }: { mode: ShellMode; children: React.ReactNode }) {
  const [user, real, preview] = await Promise.all([getSession(), getRealSession(), getPreview()]);
  if (!user || !real) redirect("/login");
  const previewInfo = preview && {
    teamId: preview.teamId,
    teamName: teamPath(preview.teamId),
    roleLabel: childTeams(preview.teamId).length ? "본부장" : roleLabelIn(preview.teamId, preview.role),
  };
  const live = await liveCounts(user, real);
  return <ShellFrame data={buildShellData(user, mode, isAdmin(real), previewInfo, live)}>{children}</ShellFrame>;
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
