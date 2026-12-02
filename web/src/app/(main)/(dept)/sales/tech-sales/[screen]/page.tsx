import { screenParams } from "../../../../../../lib/menu";
import { DeptScreenPage } from "../../../_components/DeptScreen";

// /sales/tech-sales/<screen> — the department's sub-screens and 공유용, listed in lib/menu.ts. Real pages get their own folder.
export function generateStaticParams() {
  return screenParams("tech-sales");
}

export default function TechSalesScreenPage({ params }: PageProps<"/sales/tech-sales/[screen]">) {
  return <DeptScreenPage teamId="tech-sales" params={params} />;
}