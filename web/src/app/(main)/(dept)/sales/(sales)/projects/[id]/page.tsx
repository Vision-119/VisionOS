import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Card, EmptyState, Loading, PageHeader, Pill } from "../../../../../../../components/ui";
import { requireUser } from "../../../../../../../lib/auth";
import { canWriteSales } from "../../../../../../../lib/permissions";
import { getProject } from "../../../../../../../lib/repo/projects";
import { TYPES } from "../../../../../../../lib/sales/rules";
import { CommentForm } from "../../_components/CommentForm";
import { FolderActions } from "../../_components/FolderActions";
import { FolderBadge } from "../../_components/ProjectRow";
import { StageFlow } from "../../_components/StageFlow";

export const metadata: Metadata = { title: "사업 상세 | 영업본부" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const when = (iso: string) =>
  new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));

const Fact = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div>
    <dt className="text-xs text-ink-soft">{label}</dt>
    <dd className="mt-0.5 text-sm font-medium text-ink">{children}</dd>
  </div>
);

async function Detail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const [user, p] = await Promise.all([requireUser(), getProject(id)]);
  if (!p) notFound();
  const writer = canWriteSales(user);
  const contact = writer ? p.clientContact : null;

  return (
    <>
      <PageHeader
        crumb={`영업본부 · ${p.client || "발주처 미정"}`}
        title={p.name}
        backHref="/sales"
        backLabel="현황판으로"
        description={
          <span className="flex flex-wrap items-center gap-2">
            <Pill>{TYPES[p.type].n}</Pill>
            {p.status === "lead" && <Pill>영업 중</Pill>}
            {p.status === "done" && <Pill>완료</Pill>}
            {p.tag && <Pill>{p.tag}</Pill>}
            <FolderBadge link={p.folderLink} />
          </span>
        }
      />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <div className="grid content-start gap-5">
          <Card title="기본 정보">
            <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
              <Fact label="발주처">{p.client || "-"}</Fact>
              <Fact label="사업번호">{p.projectNo || "-"}</Fact>
              <Fact label="계약번호">{p.contractNo ?? "-"}</Fact>
              <Fact label="계약일">{p.contractDate ?? "-"}</Fact>
              <Fact label="납기">{p.dueDate ?? "-"}</Fact>
              <Fact label="서류 준비">
                {p.docsDone} / {p.docsTotal}
              </Fact>
              {contact && (contact.person || contact.phone) && <Fact label="실수요부서 담당자">{[contact.person, contact.phone].filter(Boolean).join(" · ")}</Fact>}
            </dl>
          </Card>
          <Card title="단계와 서류" aside="체크 = 폴더에서 확인된 서류">
            <StageFlow type={p.type} status={p.status} stage={p.stage} docs={p.docs} />
          </Card>
        </div>
        <div className="grid content-start gap-5">
          <Card title="사업 폴더">
            <FolderActions
              id={p.id}
              typeName={TYPES[p.type].n}
              client={p.client}
              name={p.name}
              contractNo={p.contractNo}
              folderLink={p.folderLink}
              nasPath={p.nasPath}
              candidatePath={p.candidatePath}
              canWrite={writer}
            />
          </Card>
          <Card title="진행 사항" aside="최신순">
            {writer && (
              <div className="mb-4">
                <CommentForm projectId={p.id} />
              </div>
            )}
            {p.events.length === 0 ? (
              <EmptyState>아직 기록이 없습니다.</EmptyState>
            ) : (
              <ul className="grid">
                {p.events.map((e, i) => (
                  <li key={`${e.at}-${i}`} className="border-t border-line py-2.5 first:border-t-0">
                    <p className="text-sm whitespace-pre-wrap text-ink">{e.text}</p>
                    <p className="mt-0.5 text-xs text-ink-soft">
                      {when(e.at)}
                      {e.actor ? ` · ${e.actor}` : ""}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}

export default function ProjectDetailPage({ params }: PageProps<"/sales/projects/[id]">) {
  return (
    <Suspense fallback={<Loading />}>
      <Detail params={params} />
    </Suspense>
  );
}
