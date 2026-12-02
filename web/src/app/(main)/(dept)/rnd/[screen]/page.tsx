import { screenParams } from "../../../../../lib/menu";
import { DeptScreenPage } from "../../_components/DeptScreen";

// /rnd/<screen> — the department's sub-screens and 공유용, listed in lib/menu.ts. Real pages get their own folder.
export function generateStaticParams() {
  return screenParams("rnd");
}

export default function RndScreenPage({ params }: PageProps<"/rnd/[screen]">) {
  return <DeptScreenPage teamId="rnd" params={params} />;
}