import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Loading, PageHeader } from "../../../../components/ui";
import { getRealSession, requireUser } from "../../../../lib/auth";
import { today } from "../../../../lib/date";
import { childTeams, ORG } from "../../../../lib/org";
import { isAdmin } from "../../../../lib/permissions";
import { listRequests, systemUserId, type RequestFilter } from "../../../../lib/repo/requests";
import { isUuid } from "../../../../lib/repo/users";
import { actionsFor, daysUntil, isOpen, receivingTeams, sideOf } from "../../../../lib/requests";
import { NewRequestForm, RequestList, type RequestView } from "./_components/RequestBoard";

export const metadata: Metadata = { title: "요청함 | Vision119 OS" };

// /requests — 부서 사이의 요청. 받은 요청(내 부서로 온 것) · 보낸 요청(내가 보낸 것) · 전체(관리자).
// 흐름: 요청 → 접수 → 진행 → 완료, 중간에 지연(사유) · 반려/취소(사유). 지우지 않고 닫는다.
const TABS = [
  { id: "received", label: "받은 요청" },
  { id: "sent", label: "보낸 요청" },
  { id: "all", label: "전체", adminOnly: true },
] as const;
type Tab = (typeof TABS)[number]["id"];

export default function RequestsPage({ searchParams }: PageProps<"/requests">) {
  return (
    <Suspense fallback={<Loading />}>
      <Body searchParams={searchParams} />
    </Suspense>
  );
}

/** Teams a request can go to: every department except 자회사 (no screens yet), divisions before their teams. */
const targetTeams = () =>
  ORG.filter((t) => !t.parentId && !t.subsidiary).flatMap((t) => [
    { id: t.id, name: t.name },
    ...childTeams(t.id).map((k) => ({ id: k.id, name: `${t.name} · ${k.name}` })),
  ]);

async function Body({ searchParams }: { searchParams: PageProps<"/requests">["searchParams"] }) {
  const [user, real, date] = await Promise.all([requireUser(), getRealSession(), today()]);
  const admin = isAdmin(user);
  const raw = (await searchParams).tab;
  const tabs = TABS.filter((t) => !("adminOnly" in t) || admin);
  const tab: Tab = tabs.some((t) => t.id === raw) ? (raw as Tab) : "received";
  // Test accounts: their requests belong to the system row with their email.
  const myId = !real ? null : isUuid(real.id) ? real.id : await systemUserId(real.email).catch(() => null);
  const myTeams = receivingTeams(user);

  // A test account that has never sent anything has no row yet → nothing to list.
  const filter: RequestFilter | null =
    tab === "all" ? { kind: "all" } : tab === "sent" ? (myId ? { kind: "sent", requesterId: myId } : null) : { kind: "received", teams: myTeams };
  const rows = filter ? await listRequests(filter) : [];

  const views: RequestView[] = rows.map((r) => ({
    ...r,
    dueIn: daysUntil(r.dueDate, date),
    actions: actionsFor(r.status, sideOf(user, myId, r)),
  }));
  const open = views.filter((v) => isOpen(v.status)).length;

  return (
    <>
      <PageHeader
        crumb="공통 · 요청함"
        title="요청함"
        description="부서 사이의 요청을 보내고 받습니다. 요청 → 접수 → 진행 → 완료 순서로 움직이고, 늦어지면 지연 사유를 남깁니다."
        action={
          <nav aria-label="요청 구분" className="inline-flex rounded-xl border border-line bg-surface p-1">
            {tabs.map((t) => (
              <Link
                key={t.id}
                href={t.id === "received" ? "/requests" : `/requests?tab=${t.id}`}
                aria-current={tab === t.id ? "page" : undefined}
                className={`rounded-lg px-4 py-2 text-[15px] font-semibold ${tab === t.id ? "bg-ink text-surface" : "text-ink-soft hover:text-ink"}`}
              >
                {t.label}
              </Link>
            ))}
          </nav>
        }
      />

      <div className="mb-4">
        <NewRequestForm teams={targetTeams()} today={date} startOpen={views.length === 0} />
      </div>
      <p className="mb-3 text-sm text-ink-soft">
        {tab === "received" && (myTeams.length ? "내 부서로 온 요청입니다." : "소속 부서가 없어 받은 요청이 없습니다.")}
        {tab === "sent" && "내가 보낸 요청입니다."}
        {tab === "all" && "모든 부서의 요청입니다."} 처리 중 {open}건 · 전체 {views.length}건
      </p>
      <RequestList items={views} tab={tab} />
    </>
  );
}
