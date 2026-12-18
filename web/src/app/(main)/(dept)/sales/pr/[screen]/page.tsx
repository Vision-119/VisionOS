import { screenParams } from "../../../../../../lib/menu";
import { DeptScreenPage } from "../../../_components/DeptScreen";

// /sales/pr/<screen> — the department's sub-screens and 공유용, listed in lib/menu.ts. Real pages get their own folder.
export function generateStaticParams() {
  return screenParams("pr");
}

export default function PrScreenPage({ params }: PageProps<"/sales/pr/[screen]">) {
  return <DeptScreenPage teamId="pr" params={params} />;
}