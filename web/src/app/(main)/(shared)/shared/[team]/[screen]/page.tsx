import { Suspense } from "react";
import { NoAccess } from "../../../../../../components/AppHeader";
import { Loading, PageHeader } from "../../../../../../components/ui";
import { requireUser } from "../../../../../../lib/auth";
import { DEPT_SCREENS, findScreen, teamName } from "../../../../../../lib/menu";
import { canViewShared } from "../../../../../../lib/sharing";
import { ScreenBody } from "../../../../(dept)/_components/DeptScreen";

// /shared/<team>/<screen> — read-only view of a screen another department shared ("main" = its main screen).
export function generateStaticParams() {
  return Object.entries(DEPT_SCREENS).flatMap(([team, screens]) =>
    screens.filter((s) => s.shareable).map((s) => ({ team, screen: s.key || "main" })),
  );
}

async function SharedView({ params }: { params: Promise<{ team: string; screen: string }> }) {
  const { team, screen: raw } = await params;
  const key = raw === "main" ? "" : raw;
  const screen = findScreen(team, key);
  const user = await requireUser();

  if (!screen?.shareable || !canViewShared(user, team, key)) {
    return <NoAccess message="이 화면은 소속 부서에 공유되지 않았습니다. 공유는 화면을 가진 부서의 팀장이 정합니다." />;
  }

  return (
    <>
      <PageHeader crumb={`공유 받은 화면 · ${teamName(team)}`} title={screen.label} description={`${teamName(team)}의 화면을 읽기 전용으로 봅니다.`} />
      <ScreenBody teamId={team} screen={screen} readOnly />
    </>
  );
}

export default function SharedScreenPage({ params }: PageProps<"/shared/[team]/[screen]">) {
  return (
    <Suspense fallback={<Loading />}>
      <SharedView params={params} />
    </Suspense>
  );
}
