import { screenParams } from "../../../../../../lib/menu";
import { DeptScreenPage } from "../../../_components/DeptScreen";

// /sales/sales-planning/<screen> — the department's sub-screens and 공유용, listed in lib/menu.ts. Real pages get their own folder.
export function generateStaticParams() {
  return screenParams("sales-planning");
}

export default function SalesPlanningScreenPage({ params }: PageProps<"/sales/sales-planning/[screen]">) {
  return <DeptScreenPage teamId="sales-planning" params={params} />;
}