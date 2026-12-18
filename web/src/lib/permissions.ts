import type { Item, User } from "../types";
import { childTeams, getTeam } from "./org";

// Single source of truth for who can do what. Every page and action checks here.
//
//            | Can see                         | Can manage
// super admin| every team                      | everything + who is 관리자 / 수퍼관리자
// admin      | every team                      | everything + users/teams/settings (팀장·멤버 only)
// leader     | own team (본부장: its sub-teams) | every item in those teams
// member     | own team                        | own items only
// 영업본부: every team in the division may open (read) all its sub-teams' pages (DIVISION_OPEN_TEAMS); writing stays own team.

export const isAdmin = (user: User) => user.role === "admin";

/** The user's own team, or — for a division head like 영업본부장 — one of its sub-teams. */
export const inOwnScope = (user: User, teamId: string) =>
  !!user.teamId && (user.teamId === teamId || getTeam(teamId)?.parentId === user.teamId);

/** Team pages shown in 내 업무 mode. */
export const workTeams = (user: User) => {
  const team = getTeam(user.teamId);
  if (!team) return [];
  const subs = childTeams(team.id);
  return subs.length ? subs : [team];
};

export const canViewTeam = (user: User, teamId: string) => isAdmin(user) || inOwnScope(user, teamId);

/** Sub-teams whose pages every team in the same division may open, read-only unless it is their own team.
 * 2026-12-11: 영업기획 현황판(지금 영업 현황판) → 영업본부 전체. 2026-12-15: 영업본부 전원이 네 부서(본부·기술영업·영업기획·홍보) 화면을 모두 봄. */
export const DIVISION_OPEN_TEAMS = ["sales-planning", "tech-sales", "pr"];

/** Is the user in the division that owns this sub-team (the division itself or any of its sub-teams)? */
const inSameDivision = (user: User, teamId: string) => {
  const division = getTeam(teamId)?.parentId;
  const mine = getTeam(user.teamId);
  return !!division && !!mine && (mine.id === division || mine.parentId === division);
};

/** May the user open this team's pages? Own scope, or a division-open team in the user's division. Writing is checked separately. */
export const canOpenTeamPages = (user: User, teamId: string) =>
  canViewTeam(user, teamId) || (DIVISION_OPEN_TEAMS.includes(teamId) && inSameDivision(user, teamId));

export const canCreateItem =(user: User, teamId: string) => canViewTeam(user, teamId);

export const canManageItem = (user: User, item: Item) =>
  isAdmin(user) || item.ownerId === user.id || (user.role === "leader" && inOwnScope(user, item.teamId));

export const canManageOrg = isAdmin;

/** 수퍼관리자 only: make someone 관리자 or 수퍼관리자, or change anything about a 관리자·수퍼관리자 (incl. their password). */
export const canManageAccess = (user: User) => isAdmin(user) && !!user.superAdmin;

/** 영업본부 and its sub-teams (or admin) may write to the 영업본부 현황판. */
export const canWriteSales = (user: Pick<User, "role" | "teamId">) => {
  if (user.role === "admin") return true;
  const team = getTeam(user.teamId);
  return !!team && (team.id === "sales" || team.parentId === "sales");
};
