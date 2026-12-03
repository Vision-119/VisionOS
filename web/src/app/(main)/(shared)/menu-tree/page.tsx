import type { Metadata } from "next";
import { Suspense } from "react";
import { NoAccess } from "../../../../components/AppHeader";
import { Icon } from "../../../../components/shell/Icon";
import { Card, Loading, PageHeader, Pill } from "../../../../components/ui";
import { requireUser } from "../../../../lib/auth";
import { COMMON_BOTTOM, COMMON_TOP, DEPT_SCREENS, TEAM_DOT, teamName, topLinks } from "../../../../lib/menu";
import { ORG } from "../../../../lib/org";
import { isAdmin } from "../../../../lib/permissions";

export const metadata: Metadata = { title: "메뉴 트리 | Vision119 OS" };

// /menu-tree — every menu in the portal, generated from lib/menu.ts. 관리자 only.
async function Tree() {
  const user = await requireUser();
  if (!isAdmin(user)) return <NoAccess message="메뉴 트리는 관리자만 볼 수 있습니다." />;
  return (
    <>
      <PageHeader
        crumb="공통 · 메뉴 트리"
        title="메뉴 트리"
        description="포털의 모든 메뉴입니다. 위·아래 공통 메뉴는 모두에게 같고, 가운데 부서 메뉴는 소속 부서에 따라 바뀝니다."
      />
      <div className="grid gap-5 lg:grid-cols-[280px_1fr]">
        <Card title="공통 메뉴" className="self-start">
          <ul className="space-y-2 text-sm">
            {[...COMMON_TOP, ...topLinks(true).filter((l) => !COMMON_TOP.includes(l)), ...COMMON_BOTTOM].map((l) => (
              <li key={l.href} className="flex items-center gap-2.5 text-ink">
                <Icon name={l.icon} className="size-4 text-ink-soft" />
                {l.label}
              </li>
            ))}
          </ul>
        </Card>
        <div className="grid gap-5 sm:grid-cols-2">
          {ORG.filter((t) => DEPT_SCREENS[t.id]).map((t) => (
            <Card
              key={t.id}
              title={
                <span className="flex items-center gap-2">
                  <span aria-hidden className={`size-2.5 rounded-full ${TEAM_DOT[t.id]}`} />
                  {teamName(t.id)}
                  {t.parentId && <span className="text-xs font-normal text-ink-soft">({teamName(t.parentId)})</span>}
                </span>
              }
            >
              <ul className="space-y-2 text-sm">
                <li className="flex items-center gap-2.5 text-ink">
                  <Icon name="share" className="size-4 text-ink-soft" />
                  공유용
                </li>
                {DEPT_SCREENS[t.id].map((s) => (
                  <li key={s.key} className="flex items-center gap-2.5 text-ink">
                    <Icon name={s.icon} className="size-4 text-ink-soft" />
                    <span className="flex-1">{s.label}</span>
                    {s.shareable && <Pill>공유 가능</Pill>}
                  </li>
                ))}
              </ul>
            </Card>
          ))}
        </div>
      </div>
    </>
  );
}

export default function MenuTreePage() {
  return (
    <Suspense fallback={<Loading />}>
      <Tree />
    </Suspense>
  );
}
