import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { NoAccess } from "../../../../components/AppHeader";
import { Card, Loading, PageHeader, PlannedBadge, StatusBadge } from "../../../../components/ui";
import { requireUser } from "../../../../lib/auth";
import { isAdmin } from "../../../../lib/permissions";
import { DEPT_SCREENS, screenHref, teamName } from "../../../../lib/menu";
import { ORG } from "../../../../lib/org";
import { shareState } from "../../../../lib/sharing";

export const metadata: Metadata = { title: "메뉴 점검 | Vision119 OS" };

// /menu-check — every department screen: built yet? shareable? shared with whom?
async function Table() {
  const user = await requireUser();
  if (!isAdmin(user)) return <NoAccess message="메뉴 점검은 관리자만 볼 수 있습니다." />;
  const rows = ORG.filter((t) => DEPT_SCREENS[t.id]).flatMap((t) =>
    DEPT_SCREENS[t.id].map((s) => ({ team: t.id, screen: s, shared: shareState(t.id, s.key).targets })),
  );
  const built = rows.filter((r) => r.screen.built).length;

  return (
    <>
      <PageHeader
        crumb="공통 · 메뉴 점검"
        title="메뉴 점검"
        description={`부서 화면 ${rows.length}개 중 ${built}개가 만들어졌습니다. 화면마다 공유 가능 여부와 현재 공유 대상을 확인합니다.`}
      />
      <Card>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs text-ink-soft">
                <th className="py-2.5 pr-3 font-medium">부서</th>
                <th className="py-2.5 pr-3 font-medium">화면</th>
                <th className="py-2.5 pr-3 font-medium">상태</th>
                <th className="py-2.5 pr-3 font-medium">공유</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ team, screen, shared }) => (
                <tr key={`${team}:${screen.key}`} className="border-b border-line last:border-0">
                  <td className="py-2.5 pr-3 text-ink-muted">{teamName(team)}</td>
                  <td className="py-2.5 pr-3">
                    <Link href={screenHref(team, screen.key)} className="font-medium text-ink underline-offset-2 hover:underline">
                      {screen.label}
                    </Link>
                  </td>
                  <td className="py-2.5 pr-3">{screen.built ? <StatusBadge status="done">사용 중</StatusBadge> : <PlannedBadge />}</td>
                  <td className="py-2.5 pr-3 text-ink-muted">
                    {!screen.shareable ? "공유 불가" : shared.length ? shared.map(teamName).join(", ") : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}

export default function MenuCheckPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Table />
    </Suspense>
  );
}
