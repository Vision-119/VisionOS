import Link from "next/link";
import { Pill, StageLamp, StatusBadge } from "../../../../../../components/ui";
import type { ProjectListItem } from "../../../../../../lib/repo/projects";
import { TYPES, stagesOf } from "../../../../../../lib/sales/rules";

export function FolderBadge({ link }: { link: ProjectListItem["folderLink"] }) {
  if (link === "pending") return <StatusBadge status="request">폴더 대기</StatusBadge>;
  if (link === "candidate") return <StatusBadge status="progress">연결 후보</StatusBadge>;
  return null;
}

/** 보드의 한 줄: 사업명 · 유형 · 단계 램프 · 폴더 배지. */
export function ProjectRow({ p }: { p: ProjectListItem }) {
  const stages = stagesOf(p.type, p.status).map((s) => s.n);
  const stage = p.status === "done" ? stages.length - 1 : Math.min(Math.max(p.stage, 0), stages.length - 1);
  return (
    <li>
      <Link
        href={`/sales/projects/${p.id}`}
        className="grid items-center gap-x-4 gap-y-2 rounded-xl px-3 py-3 hover:bg-sunk sm:grid-cols-[minmax(0,1fr)_auto_6rem]"
      >
        <span className="flex min-w-0 items-center gap-2">
          <span className="truncate text-sm font-semibold text-ink">{p.name}</span>
          <Pill>{TYPES[p.type].n}</Pill>
          {p.tag && <Pill>{p.tag}</Pill>}
        </span>
        <StageLamp stage={stage} stages={stages} />
        <span className="sm:text-right">
          <FolderBadge link={p.folderLink} />
        </span>
      </Link>
    </li>
  );
}
