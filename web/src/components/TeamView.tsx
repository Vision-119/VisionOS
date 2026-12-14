import Link from "next/link";
import { addItem, deleteItem } from "../app/(main)/(dept)/_lib/actions";
import { db } from "../lib/db";
import { listUsers, usersInTeam } from "../lib/repo/users";
import { deptHref, getTeam, roleLabelIn, teamPath } from "../lib/org";
import { canCreateItem, canManageItem } from "../lib/permissions";
import type { Team, User } from "../types";
import { cardClass } from "./AppHeader";

/** Team page body, shared by 내 업무 (/x, /sales/x) and 관리자 (/admin/teams/x) modes. */
export async function TeamView({ teamId, user }: { teamId: string; user: User }) {
  const members = await usersInTeam(teamId);
  const items = db.items.inTeam(teamId);

  return (
    <>
      <h1 className="text-2xl font-bold tracking-tight">{teamPath(teamId)}</h1>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_320px]">
        <section className={cardClass}>
          <h2 className="font-semibold">팀 항목</h2>

          {canCreateItem(user, teamId) && (
            <form action={addItem.bind(null, teamId)} className="mt-4 flex gap-2">
              <input
                name="title"
                required
                placeholder="새 항목 제목"
                className="h-10 min-w-0 flex-1 rounded-lg border border-line-strong bg-surface px-3 text-sm text-ink outline-none focus:border-brand-500"
              />
              <button type="submit" className="h-10 shrink-0 rounded-lg bg-button px-4 text-sm font-semibold text-button-ink hover:bg-button-hover">
                추가
              </button>
            </form>
          )}

          <ul className="mt-4 divide-y divide-line">
            {items.map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="truncate font-medium">{item.title}</p>
                  <p className="text-xs text-ink-soft">
                    {members.find((m) => m.id === item.ownerId)?.name ?? "알 수 없음"} · {item.createdAt}
                  </p>
                </div>
                {canManageItem(user, item) && (
                  <form action={deleteItem.bind(null, item.id)}>
                    <button type="submit" className="text-sm text-ink-soft hover:text-status-late">삭제</button>
                  </form>
                )}
              </li>
            ))}
            {items.length === 0 && <li className="py-3 text-sm text-ink-soft">항목이 없습니다.</li>}
          </ul>
        </section>

        <aside className={cardClass}>
          <h2 className="font-semibold">구성원</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {members.map((m) => (
              <li key={m.id} className="flex justify-between gap-2">
                <span>
                  {m.name} <span className="text-ink-soft">{m.title}</span>
                </span>
                <span className="text-ink-soft">
                  {m.ext && `☎ ${m.ext} · `}
                  {roleLabelIn(m.teamId, m.role)}
                </span>
              </li>
            ))}
          </ul>
        </aside>
      </div>
    </>
  );
}

/** Grid of team cards linking to `${basePath}/${team.id}`, or to the team's 내 업무 page when no basePath is given. */
export async function TeamCards({ teams, basePath }: { teams: Team[]; basePath?: string }) {
  const staff = await listUsers();
  return (
    <section className="grid content-start gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
      {teams.map((team) => {
        const parent = getTeam(team.parentId ?? null);
        return (
          <Link key={team.id} href={basePath ? `${basePath}/${team.id}` : deptHref(team.id)} className={`${cardClass} transition-colors hover:border-brand-500`}>
            {parent && <p className="text-xs text-ink-soft">{parent.name}</p>}
            <h3 className="font-semibold">{team.name}</h3>
            <p className="mt-2 text-sm text-ink-soft">
              구성원 {staff.filter((u) => u.teamId === team.id).length}명 · 항목 {db.items.inTeam(team.id).length}건
            </p>
          </Link>
        );
      })}
    </section>
  );
}
