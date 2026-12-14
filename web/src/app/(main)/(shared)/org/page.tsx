import type { Metadata } from "next";
import { Suspense } from "react";
import OrgChart from "../../../../components/OrgChart";
import { Card, Loading, PageHeader } from "../../../../components/ui";
import { requireUser } from "../../../../lib/auth";
import { buildOrgChart } from "../../../../lib/orgChart";

export const metadata: Metadata = { title: "조직도 | Vision119 OS" };

async function Chart() {
  await requireUser();
  const org = await buildOrgChart();
  return (
    <>
      <PageHeader crumb="공통 · 조직도" title="조직도" description={`전 직원 ${org.count}명 — 이름 · 직급 · 내선으로 찾을 수 있습니다.`} />
      <Card>
        <OrgChart root={org} />
      </Card>
    </>
  );
}

export default function OrgPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Chart />
    </Suspense>
  );
}
