import { Card, PageHeader } from "../../../../components/ui";
import { screensOf, teamName } from "../../../../lib/menu";
import { getTeam } from "../../../../lib/org";
import { shareState, shareTargets } from "../../../../lib/sharing";
import ShareMatrix from "./ShareMatrix";

/** 공유용: which of this department's screens other departments may see (read-only). */
export default function ShareSettings({ teamId, canEdit }: { teamId: string; canEdit: boolean }) {
  const team = getTeam(teamId);
  const parent = getTeam(team?.parentId);
  const targets = shareTargets(teamId).map((t) => ({ id: t.id, name: t.name }));
  const rows = screensOf(teamId).map((s) => {
    const st = shareState(teamId, s.key);
    return { key: s.key, label: s.label, shareable: !!s.shareable, targets: st.targets, updatedBy: st.updatedBy, updatedAt: st.updatedAt };
  });
  const last = rows.filter((r) => r.updatedAt).sort((a, b) => (b.updatedAt ?? "").localeCompare(a.updatedAt ?? ""))[0];

  return (
    <>
      <PageHeader
        crumb={[parent?.name, team?.name, "공유용"].filter(Boolean).join(" · ")}
        title={`${teamName(teamId)} · 공유용`}
        description="다른 부서가 읽기 전용으로 볼 수 있는 화면을 고릅니다. 체크한 부서의 '공유 받은 화면'에 바로 나타납니다. 처음에는 아무에게도 공유되지 않습니다."
      />
      <Card
        title="화면별 공유 대상"
        aside={last ? `마지막 변경: ${last.updatedAt} ${last.updatedBy}` : undefined}
      >
        <ShareMatrix teamId={teamId} rows={rows} targets={targets} canEdit={canEdit} />
      </Card>
    </>
  );
}
