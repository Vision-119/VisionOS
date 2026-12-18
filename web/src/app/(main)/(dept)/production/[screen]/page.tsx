import { screenParams } from "../../../../../lib/menu";
import { DeptScreenPage } from "../../_components/DeptScreen";

// /production/<screen> — the department's sub-screens and 공유용, listed in lib/menu.ts. Real pages get their own folder.
export function generateStaticParams() {
  return screenParams("production");
}

export default function ProductionScreenPage({ params }: PageProps<"/production/[screen]">) {
  return <DeptScreenPage teamId="production" params={params} />;
}