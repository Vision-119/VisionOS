import type { User } from "../types";
import { listUsers } from "./repo/users";
import { bySeniority, childTeams, COMPANY_NAME, getTeam, isHead } from "./org";

// Plain, serializable tree for the client-side <OrgChart />.

export type OrgPerson = {
  id: string;
  name: string;
  title: string;
  ext: string;
  email: string;
  team: string;
  head: boolean;
};

export type OrgNode = {
  id: string;
  name: string;
  /** Everyone in this node and below. */
  count: number;
  people: OrgPerson[];
  children: OrgNode[];
};

const toPerson = (u: User): OrgPerson => ({
  id: u.id,
  name: u.name,
  title: u.title,
  ext: u.ext,
  email: u.email,
  team: getTeam(u.teamId)?.name ?? COMPANY_NAME,
  head: isHead(u),
});

function buildNode(id: string, name: string, staff: User[]): OrgNode {
  const people = staff.filter((u) => (u.teamId ?? "") === id).sort(bySeniority).map(toPerson);
  const children = childTeams(id || undefined).map((t) => buildNode(t.id, t.name, staff));
  return { id, name, people, children, count: people.length + children.reduce((n, c) => n + c.count, 0) };
}

/** One row of 비상연락망: the team path (e.g. ["영업본부", "기술영업팀"]) and the person. */
export type ContactRow = OrgPerson & { path: string[] };

/** Everyone in org-chart order (team by team, by seniority), for the 비상연락망 table. */
export function contactRows(root: OrgNode): ContactRow[] {
  const rows: ContactRow[] = [];
  const walk = (node: OrgNode, path: string[]) => {
    node.people.forEach((p) => rows.push({ ...p, path: path.length ? path : [node.name] }));
    node.children.forEach((c) => walk(c, [...path, c.name]));
  };
  walk(root, []);
  return rows;
}

export async function buildOrgChart(): Promise<OrgNode> {
  const staff = (await listUsers()).filter((u) => !u.system && !u.test);
  return buildNode("", COMPANY_NAME, staff);
}
