import type { Role, Team, User } from "../types";

export const COMPANY_NAME = "(주)비전정보통신";

// 회사 조직도. 영업본부 is a division: its head (본부장) sits on the division itself,
// everyone else in one of its sub-teams.
export const ORG: Team[] = [
  { id: "executive", name: "임원실", noRoles: true }, // 대표·전무·이사 3명, 역할 구분 없음
  { id: "management", name: "경영지원팀" },
  { id: "sales", name: "영업본부" },
  { id: "tech-sales", name: "기술영업팀", parentId: "sales" },
  { id: "sales-planning", name: "영업기획팀", parentId: "sales", slug: "planning" },
  { id: "pr", name: "홍보팀", parentId: "sales" },
  { id: "production", name: "생산팀" },
  { id: "rnd", name: "기업부설연구소" },
  // 자회사: 아직 부서 화면을 정하지 않아 기본 홈(공통 메뉴)만 봅니다.
  { id: "sogong", name: "소공", subsidiary: true },
  { id: "udpsys", name: "유디피시스", subsidiary: true },
];

/** What a role is called in a team: 임원실 → 임원, 자회사 → 직원, otherwise 팀장/팀원. */
export const roleLabelIn = (teamId: string | null | undefined, role: Role) => {
  const t = getTeam(teamId);
  if (role !== "admin" && t?.noRoles) return "임원";
  if (role !== "admin" && t?.subsidiary) return "직원";
  return ROLE_LABEL[role];
};

export const getTeam = (id: string | null | undefined) => ORG.find((t) => t.id === id);

export const childTeams = (parentId?: string) => ORG.filter((t) => t.parentId === parentId);

/** Teams that have their own team page (leaf nodes of the org chart). */
export const MEMBER_TEAMS = ORG.filter((t) => !ORG.some((c) => c.parentId === t.id));

/** URL of a department's pages in 내 업무 mode: sub-teams live under their division (/sales/planning). The URL folder is the team's slug, or its id. */
export const deptHref = (id: string) => {
  const team = getTeam(id);
  const parent = getTeam(team?.parentId);
  const folder = team?.slug ?? id;
  return parent ? `/${parent.id}/${folder}` : `/${folder}`;
};

export const teamPath = (id: string | null) => {
  const team = getTeam(id);
  if (!team) return "";
  const parent = getTeam(team.parentId);
  return parent ? `${parent.name} › ${team.name}` : team.name;
};

export const ROLE_LABEL: Record<Role, string> = {
  admin: "관리자",
  leader: "팀장",
  member: "팀원",
};

// 직급 seniority, highest first. Unknown titles sort last.
const TITLE_RANK = ["대표이사", "전무", "상무", "이사", "고문", "본부장", "부장", "차장", "과장", "대리", "주임", "사원"];

const rank = (title: string) => {
  const i = TITLE_RANK.indexOf(title);
  return i < 0 ? TITLE_RANK.length : i;
};

export const bySeniority = (a: User, b: User) => rank(a.title) - rank(b.title) || a.name.localeCompare(b.name, "ko");

/** Shown with the "M" badge in the org chart: team leaders and the top of the company. */
export const isHead = (u: User) => u.role === "leader" || rank(u.title) === 0;
