import { Suspense } from "react";
import { NoAccess } from "../../../../components/AppHeader";
import { Loading } from "../../../../components/ui";
import { requireUser } from "../../../../lib/auth";
import { childTeams, getTeam } from "../../../../lib/org";
import { canOpenTeamPages, canViewTeam, isAdmin } from "../../../../lib/permissions";
import { Icon } from "../../../../components/shell/Icon";
import type { User } from "../../../../types";

/** Who may enter a department's pages. Returns a NoAccess message, or null if allowed. */
function denyReason(user: User, deptId: string): React.ReactNode | null {
  // A division (e.g. 영업본부): admins and anyone in the division or one of its sub-teams.
  if (childTeams(deptId).length) {
    const inDivision = user.teamId === deptId || getTeam(user.teamId)?.parentId === deptId;
    return isAdmin(user) || inDivision ? null : <NoAccess message={`${getTeam(deptId)?.name} 구성원만 볼 수 있습니다.`} />;
  }
  // A team: own team only (본부장 also sees the division's sub-teams). Admins can open every team's pages.
  // 영업본부's sub-teams are open (read) to everyone in 영업본부 (DIVISION_OPEN_TEAMS); writing is checked by each action.
  if (canOpenTeamPages(user, deptId)) return null;
  return <NoAccess message="소속 팀 페이지만 볼 수 있습니다. 다른 부서 화면은 그 부서가 공유하면 '공유 받은 화면'에서 볼 수 있습니다." />;
}

async function Gate({ deptId, children }: { deptId: string; children: React.ReactNode }) {
  const user = await requireUser();
  const denied = denyReason(user, deptId);
  if (denied) return denied;
  // Opened as another team of the same division (영업본부): say so; every action still checks the team itself.
  if (!childTeams(deptId).length && !canViewTeam(user, deptId)) {
    return (
      <>
        <p className="mb-4 flex items-center gap-2 rounded-xl border border-brand-100 bg-brand-50 px-4 py-2.5 text-sm text-brand-800 dark:border-brand-800 dark:bg-brand-900 dark:text-brand-100">
          <Icon name="eye" className="size-4" />
          {getTeam(deptId)?.name} 화면입니다. 다른 팀 화면이라 읽기만 할 수 있습니다.
        </p>
        {children}
      </>
    );
  }
  return children;
}

/**
 * Wraps every page of one department with its access check. Use it in the department's layout.tsx.
 * The department's menu (sidebar + top tabs) comes from lib/menu.ts.
 */
export function DeptShell({ deptId, children }: { deptId: string; children: React.ReactNode }) {
  return (
    <Suspense fallback={<Loading />}>
      <Gate deptId={deptId}>{children}</Gate>
    </Suspense>
  );
}
