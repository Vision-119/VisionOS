import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading, PageHeader } from "../../../../../../components/ui";
import { requireUser } from "../../../../../../lib/auth";
import { today } from "../../../../../../lib/date";
import { canWriteSales, isAdmin } from "../../../../../../lib/permissions";
import { listTargets, listVisits } from "../../../../../../lib/repo/visits";
import VisitBoard from "../_components/VisitBoard";

export const metadata: Metadata = { title: "영업보고 | 영업기획팀" };

// /sales/planning/report — 영업보고: 영업분석에서 가기로 한 기관의 방문 계획·기록.
// 「VS영업기획 현황판」 artifact 이식 1단계 (Postgres sales_visit·sales_target).
async function Report() {
  const user = await requireUser();
  const [visits, targets, day] = await Promise.all([listVisits(), listTargets(), today()]);
  return <VisitBoard visits={visits} targets={targets} today={day} canWrite={canWriteSales(user)} me={user.email} admin={isAdmin(user)} />;
}

export default function SalesReportPage() {
  return (
    <>
      <PageHeader crumb="영업본부 · 영업기획팀" title="영업보고" description="찾아낸 기관 중 가기로 한 곳의 방문 계획과 결과를 기록합니다. 계약되면 기관별에서 「계약 완료」로 닫습니다." />
      <Suspense fallback={<Loading />}>
        <Report />
      </Suspense>
    </>
  );
}
