import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Card, EmptyState, Loading, PageHeader, primaryButton } from "../../../../../components/ui";
import { requireUser } from "../../../../../lib/auth";
import { canWriteSales } from "../../../../../lib/permissions";
import { listProjects } from "../../../../../lib/repo/projects";
import { TAB_OF, TABS, type TabKey } from "../../../../../lib/sales/rules";
import { BoardFilters, STATUSES, type StKey } from "./_components/BoardFilters";
import { KpiStrip } from "./_components/KpiStrip";
import { ProjectRow } from "./_components/ProjectRow";

export const metadata: Metadata = { title: "사업 현황판 | 영업본부" };

const norm = (s: string) => s.normalize("NFC").toLowerCase();
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

async function Board({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [user, sp, projects] = await Promise.all([requireUser(), searchParams, listProjects()]);
  const tab = (TABS.some(([k]) => k === one(sp.tab)) ? one(sp.tab) : "") as TabKey | "";
  const st = (STATUSES.some(([k]) => k === one(sp.st)) ? one(sp.st) : "run") as StKey;
  const q = one(sp.q).trim().slice(0, 100);
  const needle = norm(q);

  // 탭 숫자는 현재 상태·검색 기준 (탭을 누르면 보일 건수와 같게)
  const inStatus = projects.filter((p) => p.status === st && (!needle || norm(`${p.client} ${p.name}`).includes(needle)));
  const counts: Record<string, number> = { all: inStatus.length };
  for (const [k] of TABS) counts[k] = inStatus.filter((p) => TAB_OF[p.type] === k).length;
  const shown = tab ? inStatus.filter((p) => TAB_OF[p.type] === tab) : inStatus;

  const groups = new Map<string, typeof shown>();
  for (const p of shown) {
    const key = p.client || "발주처 미정";
    groups.set(key, [...(groups.get(key) ?? []), p]);
  }
  const sorted = [...groups.entries()].sort(([a], [b]) => a.localeCompare(b, "ko"));

  return (
    <>
      <PageHeader
        crumb="영업본부"
        title="사업 현황판"
        description="사업별 진행 단계와 필요 서류, 진행 사항을 한 화면에서 봅니다."
        action={
          canWriteSales(user) ? (
            <Link href="/sales/projects/new" className={primaryButton}>
              새 사업 등록
            </Link>
          ) : undefined
        }
      />
      <div className="grid gap-5">
        <KpiStrip projects={projects} />
        <BoardFilters tab={tab} st={st} q={q} counts={counts} />
        {projects.length === 0 ? (
          <EmptyState>등록된 사업이 없습니다. 「새 사업 등록」이나 폴더 동기화로 시작하세요.</EmptyState>
        ) : sorted.length === 0 ? (
          <EmptyState>조건에 맞는 사업이 없습니다.</EmptyState>
        ) : (
          sorted.map(([client, rows]) => (
            <Card key={client} title={client} aside={`${rows.length}건`}>
              <ul className="-mx-3 grid">
                {rows.map((p) => (
                  <ProjectRow key={p.id} p={p} />
                ))}
              </ul>
            </Card>
          ))
        )}
      </div>
    </>
  );
}

export default function SalesBoardPage({ searchParams }: PageProps<"/sales">) {
  return (
    <Suspense fallback={<Loading />}>
      <Board searchParams={searchParams} />
    </Suspense>
  );
}
