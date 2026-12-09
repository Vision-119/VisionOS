import type { Metadata } from "next";
import { Suspense } from "react";
import { NoAccess } from "../../../../../../../components/AppHeader";
import { Card, Loading, PageHeader } from "../../../../../../../components/ui";
import { requireUser } from "../../../../../../../lib/auth";
import { canWriteSales } from "../../../../../../../lib/permissions";
import { NewProjectForm } from "../../_components/NewProjectForm";

export const metadata: Metadata = { title: "새 사업 등록 | 영업본부" };

async function Gate() {
  const user = await requireUser();
  if (!canWriteSales(user)) {
    return <NoAccess message="영업본부만 사업을 등록할 수 있습니다." href="/sales" linkLabel="현황판으로" />;
  }
  return (
    <Card>
      <NewProjectForm />
    </Card>
  );
}

export default function NewProjectPage() {
  return (
    <>
      <PageHeader crumb="영업본부" title="새 사업 등록" description="분납서 PDF를 올리면 항목을 채워 줍니다. 직접 입력해도 됩니다." />
      <Suspense fallback={<Loading />}>
        <Gate />
      </Suspense>
    </>
  );
}
