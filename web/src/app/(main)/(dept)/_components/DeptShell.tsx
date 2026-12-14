import { Suspense } from "react";
import { NoAccess } from "../../../../components/AppHeader";
import { Loading } from "../../../../components/ui";
import { requireUser } from "../../../../lib/auth";
import { childTeams, getTeam } from "../../../../lib/org";
import { canOpenTeamPages, isAdmin } from "../../../../lib/permissions";
import type { User } from "../../../../types";

/** Who may enter a department's pages. Returns a NoAccess message, or null if allowed. */
function denyReason(user: User, deptId: string): React.ReactNode | null {
  // A division (e.g. 영업본부): admins and anyone in the division or one of its sub-teams.
  if (childTeams(deptId).length) {
    const inDivision = user.teamId === deptId || getTeam(user.teamId)?.parentId === deptId;
    return isAdmin(user) || inDivision ? null : <NoAccess message={`${getTeam(deptId)?.name} 구성원만 볼 수 있습니다.`} />;
  }
  // A team: own team only (본부장 also sees the division's sub-teams). Admins can open every team's pages.
  // 영업기획팀 is open to every team in 영업본부 (DIVISION_OPEN_TEAMS).
  if (canOpenTeamPages(user, deptId)) return null;
  return <NoAccess message="소속 팀 페이지만 볼 수 있습니다. 다른 부서 화면은 그 부서가 공유하면 '공유 받은 화면'에서 볼 수 있습니다." />;
}

async function Gate({ deptId, children }: { deptId: string; children: React.ReactNode }) {
  const user = await requireUser();
  const denied = denyReason(user, deptId);
  return denied ?? children;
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
