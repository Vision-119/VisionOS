import Link from "next/link";
import { Suspense } from "react";
import { Icon } from "../../../components/shell/Icon";
import { DeptLabel, dueLabel, Loading, primaryButton, SampleMark, StageLamp, StatusBadge } from "../../../components/ui";
import { requireUser } from "../../../lib/auth";
import { today } from "../../../lib/date";
import { homeDeptIds, screenHref, screensOf, sharedViewHref, TEAM_DOT, teamName } from "../../../lib/menu";
import { ORG, ROLE_LABEL, teamPath } from "../../../lib/org";
import { isAdmin } from "../../../lib/permissions";
import { projectsFor, requestsFor, STAGES } from "../../../lib/sample";
import { receivedShares } from "../../../lib/sharing";

// / — 홈. Answers "what needs me today, and where is my work stuck?"
// The 단계 램프 rows are the centrepiece; everything around them stays quiet.

function SectionHead({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="mb-3 flex items-center gap-2">
      <h2 className="text-lg font-bold text-ink">{title}</h2>
      {children}
    </div>
  );
}

async function Home() {
  const user = await requireUser();
  const date = await today();
  const depts = homeDeptIds(user);
  const myTeam = depts[depts.length - 1];
  const companyWide = !depts.length && isAdmin(user);

  const projects = projectsFor(depts);
  const requests = requestsFor(depts);
  const received = receivedShares(user);
  const waiting = companyWide ? projects : projects.filter((p) => depts.includes(p.waitingOn));
  const late = projects.filter((p) => p.status === "late").length + requests.filter((r) => r.dueIn < 0 && r.status !== "done").length;

  const summary = companyWide
    ? `진행 중인 사업 ${projects.length}건, 늦어진 일 ${late}건이 있습니다.`
    : waiting.length || requests.length
      ? `오늘 나를 기다리는 일 ${waiting.length + requests.length}건${late ? `, 그중 ${late}건이 늦었습니다` : ""}.`
      : "오늘 나를 기다리는 일이 없습니다.";

  return (
    <div className="mx-auto max-w-[1200px]">
      <header className="mb-8 flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div className="min-w-0">
          <p className="text-[13px] text-ink-soft tabular-nums">
            {date} · {teamPath(user.teamId) || "전사"} · {ROLE_LABEL[user.role]}
          </p>
          <h1 className="mt-2 text-[34px] leading-tight font-bold tracking-[-0.02em] text-ink">
            안녕하세요, {user.name} {user.title}님
          </h1>
          <p className="mt-2 text-[17px] text-ink-muted">{summary}</p>
        </div>
        <Link href="/requests" className={primaryButton}>
          요청 보내기
        </Link>
      </header>

      <div className="grid gap-x-10 gap-y-10 lg:grid-cols-[minmax(0,1fr)_340px]">
        {/* ── 진행 중인 일: the 단계 램프 rows ── */}
        <section>
          <SectionHead title={companyWide ? "전사 진행 중인 일" : "진행 중인 일"}>
            <SampleMark />
          </SectionHead>
          {projects.length ? (
            <ol className="overflow-hidden rounded-2xl border border-line bg-surface">
              {projects.map((p) => {
                const mine = !companyWide && depts.includes(p.waitingOn);
                return (
                  <li
                    key={p.code}
                    className="grid gap-x-6 gap-y-3 border-b border-line px-5 py-4 last:border-0 md:grid-cols-[minmax(0,1fr)_250px_150px] md:items-center"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-[15px] font-semibold text-ink">{p.name}</p>
                      <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-ink-soft">
                        <span className="tabular-nums">{p.code}</span>
                        <span aria-hidden>·</span>
                        {p.client}
                        {mine && <span className="ml-1 font-semibold text-brand-700 dark:text-brand-300">내 차례</span>}
                      </p>
                    </div>
                    <StageLamp stage={p.stage} stages={STAGES} late={p.status === "late"} />
                    <div className="flex items-center gap-2.5 md:justify-end">
                      <StatusBadge status={p.status}>{p.status === "late" ? `지연 ${-p.dueIn}일` : undefined}</StatusBadge>
                      {p.status !== "late" && <span className="text-[13px] text-ink-muted tabular-nums md:w-10 md:text-right">{dueLabel(p.dueIn)}</span>}
                    </div>
                  </li>
                );
              })}
            </ol>
          ) : (
            <p className="rounded-2xl border border-dashed border-line-strong px-5 py-8 text-sm text-ink-soft">
              지금 진행 중인 사업이 없습니다. 새 사업은 영업본부의 「사업」 화면에서 등록합니다.
            </p>
          )}

          {/* ── 내 부서 화면: a quiet link row ── */}
          <div className="mt-10">
            {companyWide ? (
              <>
                <SectionHead title="부서" />
                <ul className="flex flex-wrap gap-2">
                  {ORG.filter((t) => screensOf(t.id).length).map((t) => (
                    <li key={t.id}>
                      <Link href={screenHref(t.id, "")} className="flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-sm font-medium text-ink hover:border-brand-500">
                        <span aria-hidden className={`size-2.5 rounded-full ${TEAM_DOT[t.id]}`} />
                        {t.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              depts.map((id) => (
                <div key={id} className="mb-6 last:mb-0">
                  <SectionHead title={`${teamName(id)} 화면`}>
                    <Link href={screenHref(id, "share")} className="ml-auto text-xs text-ink-soft underline underline-offset-2 hover:text-ink">
                      공유용
                    </Link>
                  </SectionHead>
                  <ul className="flex flex-wrap gap-2">
                    {screensOf(id).map((s) => (
                      <li key={s.key}>
                        <Link
                          href={screenHref(id, s.key)}
                          className="flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-sm font-medium text-ink hover:border-brand-500"
                        >
                          <Icon name={s.icon} className="size-4 text-brand-700 dark:text-brand-300" />
                          {s.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))
            )}
          </div>
        </section>

        {/* ── side: 받은 요청 + 공유 받은 화면 ── */}
        <aside className="grid content-start gap-10">
          <section>
            <SectionHead title="받은 요청">
              <SampleMark />
              <Link href="/requests" className="ml-auto text-xs text-ink-soft underline underline-offset-2 hover:text-ink">
                요청함
              </Link>
            </SectionHead>
            {requests.length ? (
              <ul className="divide-y divide-line rounded-2xl border border-line bg-surface">
                {requests.map((r) => (
                  <li key={r.code} className="px-4 py-3.5">
                    <p className="text-sm font-semibold text-ink">{r.title}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <DeptLabel teamId={r.from} />
                      {companyWide && (
                        <>
                          <Icon name="chevron" className="size-3 text-ink-soft" />
                          <DeptLabel teamId={r.to} />
                        </>
                      )}
                      <StatusBadge status={r.status} />
                      <span className={`ml-auto text-xs tabular-nums ${r.dueIn < 0 ? "font-semibold text-status-late dark:text-admin-300" : "text-ink-soft"}`}>
                        {r.code} · {dueLabel(r.dueIn)}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="rounded-2xl border border-dashed border-line-strong px-4 py-6 text-sm text-ink-soft">
                받은 요청이 없습니다. 다른 부서에 부탁할 일이 있으면 「요청 보내기」를 누르세요.
              </p>
            )}
          </section>

          {!companyWide && (
            <section>
              <SectionHead title="공유 받은 화면" />
              {received.length ? (
                <ul className="flex flex-col">
                  {received.map((r) => (
                    <li key={`${r.teamId}:${r.screenKey}`}>
                      <Link
                        href={sharedViewHref(r.teamId, r.screenKey)}
                        className="flex items-center gap-3 rounded-lg px-2 py-2.5 hover:bg-sunk"
                      >
                        <span aria-hidden className={`size-2.5 shrink-0 rounded-full ${TEAM_DOT[r.teamId] ?? "bg-gray-400"}`} />
                        <span className="flex-1 truncate text-sm font-medium text-ink">{r.label}</span>
                        <span className="text-xs text-ink-soft">{teamName(r.teamId)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-ink-soft">다른 부서가 화면을 공유하면 여기에 나타납니다. 공유는 그 부서 팀장이 정합니다.</p>
              )}
            </section>
          )}

          {myTeam && (
            <p className="text-xs text-ink-soft">
              {teamName(myTeam)} 화면을 다른 부서에 보여 주려면{" "}
              <Link href={screenHref(myTeam, "share")} className="underline underline-offset-2 hover:text-ink">
                공유용
              </Link>
              에서 고르세요.
            </p>
          )}
        </aside>
      </div>
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<Loading />}>
      <Home />
    </Suspense>
  );
}
