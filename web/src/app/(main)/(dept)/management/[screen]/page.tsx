import { screenParams } from "../../../../../lib/menu";
import { DeptScreenPage } from "../../_components/DeptScreen";

// /management/<screen> — the department's sub-screens and 공유용, listed in lib/menu.ts. Real pages get their own folder.
export function generateStaticParams() {
  return screenParams("management");
}

export default function ManagementScreenPage({ params }: PageProps<"/management/[screen]">) {
  return <DeptScreenPage teamId="management" params={params} />;
}