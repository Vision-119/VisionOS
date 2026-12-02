import { screenParams } from "../../../../../../lib/menu";
import { DeptScreenPage } from "../../../_components/DeptScreen";

// /sales/<screen> — the department's sub-screens and 공유용, listed in lib/menu.ts. Real pages get their own folder.
export function generateStaticParams() {
  return screenParams("sales");
}

export default function SalesScreenPage({ params }: PageProps<"/sales/[screen]">) {
  return <DeptScreenPage teamId="sales" params={params} />;
}