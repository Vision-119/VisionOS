import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Icon } from "../../../../components/shell/Icon";
import { Card, DeptLabel, Loading, PageHeader, PlannedBadge } from "../../../../components/ui";
import { requireUser } from "../../../../lib/auth";
import { findScreen, SHARE_KEY, shareHref, teamName, type Screen } from "../../../../lib/menu";
import { getTeam } from "../../../../lib/org";
import { canEditSharing, shareState } from "../../../../lib/sharing";
import ShareSettings from "./ShareSettings";

/** Body of a screen that has no real page yet: what it will do, and who it's shared with. */
export function ScreenBody({ teamId, screen, readOnly = false }: { teamId: string; screen: Screen; readOnly?: boolean }) {
  const shared = shareState(teamId, screen.key);
  return (
    <div className="grid gap-5">
      {readOnly && (
        <p className="flex items-center gap-2 rounded-xl border border-brand-100 bg-brand-50 px-4 py-3 text-sm text-brand-800 dark:border-brand-800 dark:bg-brand-900 dark:text-brand-100">
          <Icon name="eye" className="size-4" />
          {teamName(teamId)}에서 공유한 화면입니다. 읽기 전용이라 수정할 수 없습니다.
        </p>
      )}
      <Card title="이 화면에서 할 일" aside={<PlannedBadge />}>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {(screen.features?.length ? screen.features : ["화면 구성 예정"]).map((f) => (
            <li key={f} className="rounded-xl border border-line p-4">
              <p className="text-sm font-semibold text-ink">{f}</p>
              <div className="mt-3 space-y-1.5" aria-hidden>
                <div className="h-2 w-3/4 rounded bg-sunk" />
                <div className="h-2 w-1/2 rounded bg-sunk" />
              </div>
            </li>
          ))}
        </ul>
      </Card>
      {!readOnly && screen.shareable && (
        <Card title="공유 상태" aside={<Link href={shareHref(teamId)} className="underline underline-offset-2">공유용에서 바꾸기</Link>}>
          {shared.targets.length ? (
            <div className="flex flex-wrap items-center gap-2 text-sm text-ink-muted">
              읽기 전용으로 공유 중:
              {shared.targets.map((t) => (
                <DeptLabel key={t} teamId={t} />
              ))}
            </div>
          ) : (
            <p className="text-sm text-ink-soft">아직 어느 부서에도 공유하지 않았습니다.</p>
          )}
        </Card>
      )}
    </div>
  );
}

/** Header + body for a department screen (main page or sub-page). Access is checked by the layout. */
export function DeptScreen({ teamId, screenKey }: { teamId: string; screenKey: string }) {
  const screen = findScreen(teamId, screenKey);
  if (!screen) notFound();
  const team = getTeam(teamId);
  const parent = getTeam(team?.parentId);
  return (
    <>
      <PageHeader
        crumb={[parent?.name, team?.name, screen.label].filter(Boolean).join(" · ")}
        title={`${team?.name} · ${screen.label}`}
        description={screen.features?.length ? `${screen.features.join(", ")}을(를) 다루는 화면입니다.` : undefined}
      />
      <ScreenBody teamId={teamId} screen={screen} />
    </>
  );
}

async function SharePage({ teamId }: { teamId: string }) {
  const user = await requireUser();
  return <ShareSettings teamId={teamId} canEdit={canEditSharing(user, teamId)} />;
}

async function ScreenFromParams({ teamId, params }: { teamId: string; params: Promise<{ screen: string }> }) {
  const { screen } = await params;
  if (screen === SHARE_KEY) return <SharePage teamId={teamId} />;
  return <DeptScreen teamId={teamId} screenKey={screen} />;
}

/** The page behind every department's [screen] route. */
export function DeptScreenPage({ teamId, params }: { teamId: string; params: Promise<{ screen: string }> }) {
  return (
    <Suspense fallback={<Loading />}>
      <ScreenFromParams teamId={teamId} params={params} />
    </Suspense>
  );
}
