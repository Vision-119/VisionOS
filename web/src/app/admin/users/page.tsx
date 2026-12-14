import type { Metadata } from "next";
import { Suspense } from "react";
import { cardClass, NoAccess } from "../../../components/AppHeader";
import { requireUser } from "../../../lib/auth";
import { ORG, teamPath } from "../../../lib/org";
import { canManageAccess, canManageOrg } from "../../../lib/permissions";
import { listUsers } from "../../../lib/repo/users";
import { AddUserForm, UserRow, type TeamOption } from "./UserAdmin";

export const metadata: Metadata = { title: "사용자 관리 | Vision119 OS" };

// /admin/users — 직원 명부 (DB: app_user · user_membership). 권한 등급 = app_user.access_level. 바꾼 내용은 audit_log 에 남는다.
// 관리자·수퍼관리자에 관한 것(등급·소속·상태·비밀번호)은 수퍼관리자만 바꾼다.
async function UsersContent() {
  const actor = await requireUser();
  if (!canManageOrg(actor)) return <NoAccess message="관리자만 접근할 수 있습니다." />;

  const users = (await listUsers({ includeInactive: true })).filter((u) => !u.system);
  const teams: TeamOption[] = ORG.map((t) => ({ id: t.id, label: teamPath(t.id) + (t.subsidiary ? " (자회사)" : "") }));
  const active = users.filter((u) => u.status === "active").length;
  const superAdmin = canManageAccess(actor);

  return (
    <>
      <h1 className="text-2xl font-bold tracking-tight">사용자 관리</h1>
      <p className="mt-1 text-ink-soft">
        재직 {active}명 · 전체 {users.length}명. 권한 등급·소속·상태를 바꾸면 바로 적용되고 기록이 남습니다. 퇴사로 바꾸면 로그인할 수 없습니다.
        {!superAdmin && " 관리자·수퍼관리자는 수퍼관리자만 바꿀 수 있습니다."}
      </p>

      <section className={`${cardClass} mt-6`}>
        <h2 className="mb-3 font-semibold">직원 추가</h2>
        <AddUserForm teams={teams} superAdmin={superAdmin} />
      </section>

      <section className={`${cardClass} mt-6 overflow-x-auto`}>
        <table className="w-full min-w-180 text-sm">
          <thead className="text-left text-ink-soft">
            <tr>
              <th className="pb-2 font-medium">이름</th>
              <th className="pb-2 font-medium">권한 등급</th>
              <th className="pb-2 font-medium">소속</th>
              <th className="pb-2 font-medium">상태</th>
              <th className="pb-2" />
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {users.map((u) => (
              <UserRow
                key={u.id}
                teams={teams}
                superAdmin={superAdmin}
                u={{
                  id: u.id,
                  name: u.name,
                  title: u.title,
                  email: u.email,
                  ext: u.ext,
                  level: u.level,
                  teamId: u.teamId,
                  status: u.status,
                  company: u.company,
                  hasPassword: u.hasPassword,
                  lastLoginAt: u.lastLoginAt,
                  isSelf: u.id === actor.id,
                }}
              />
            ))}
          </tbody>
        </table>
        {!users.length && <p className="py-6 text-center text-ink-soft">등록된 직원이 없습니다. 직원 명부를 먼저 넣어 주세요 (tools/staff-import).</p>}
      </section>
    </>
  );
}

export default function UsersPage() {
  return (
    <Suspense fallback={<p className="text-ink-soft">불러오는 중…</p>}>
      <UsersContent />
    </Suspense>
  );
}
