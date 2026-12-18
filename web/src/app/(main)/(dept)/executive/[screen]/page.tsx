import { screenParams } from "../../../../../lib/menu";
import { DeptScreenPage } from "../../_components/DeptScreen";

// /executive/<screen> — the department's sub-screens and 공유용, listed in lib/menu.ts. Real pages get their own folder.
export function generateStaticParams() {
  return screenParams("executive");
}

export default function ExecutiveScreenPage({ params }: PageProps<"/executive/[screen]">) {
  return <DeptScreenPage teamId="executive" params={params} />;
}