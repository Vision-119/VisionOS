import type { Metadata } from "next";
import { Suspense } from "react";
import { Card, Loading, PageHeader } from "../../../../components/ui";
import { requireUser } from "../../../../lib/auth";
import { buildOrgChart, contactRows } from "../../../../lib/orgChart";

export const metadata: Metadata = { title: "비상연락망 | Vision119 OS" };

// Built from the staff records (same source as 조직도), never from a pasted list:
// personal numbers stay out of the code. 휴대폰 shows once the staff record has a mobile field.

async function Table() {
  await requireUser();
  const rows = contactRows(await buildOrgChart());
  return (
    <>
      <PageHeader
        crumb="공통 · 비상연락망"
        title="비상연락망"
        description={`전 직원 ${rows.length}명 · 대표전화 031-658-8904 · FAX 031-658-4904`}
      />
      <Card>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="border-b border-line-strong text-left text-xs text-ink-soft">
                <th className="py-2 pr-3 font-medium">팀명</th>
                <th className="py-2 pr-3 font-medium">직급</th>
                <th className="py-2 pr-3 font-medium">성명</th>
                <th className="py-2 pr-3 font-medium">내선번호</th>
                <th className="py-2 pr-3 font-medium">휴대폰</th>
                <th className="py-2 font-medium">메일주소</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => {
                const team = r.path.join(" › ");
                const first = i === 0 || rows[i - 1].path.join(" › ") !== team;
                return (
                  <tr key={r.id} className={`${first ? "border-t border-line" : ""} hover:bg-sunk`}>
                    <td className="py-2 pr-3 text-ink-muted">{first ? team : ""}</td>
                    <td className="py-2 pr-3 text-ink-muted">{r.title || "-"}</td>
                    <td className="py-2 pr-3 font-semibold text-ink">{r.name}</td>
                    <td className="py-2 pr-3 tabular-nums text-ink">{r.ext || "-"}</td>
                    <td className="py-2 pr-3 text-ink-soft">-</td>
                    <td className="py-2">
                      {r.email ? (
                        <a href={`mailto:${r.email}`} className="text-ink-muted hover:text-accent hover:underline">
                          {r.email}
                        </a>
                      ) : (
                        "-"
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}

export default function ContactsPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Table />
    </Suspense>
  );
}
