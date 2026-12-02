"use client";

import { useActionState, useState } from "react";
import { primaryButton } from "../../../../components/ui";
import { saveShareSettings } from "../_lib/shareActions";

type Row = { key: string; label: string; shareable: boolean; targets: string[] };
type Target = { id: string; name: string };

const cellId = (screen: string, target: string) => `${screen}|${target}`;

export default function ShareMatrix({ teamId, rows, targets, canEdit }: { teamId: string; rows: Row[]; targets: Target[]; canEdit: boolean }) {
  const [state, action, pending] = useActionState(saveShareSettings.bind(null, teamId), undefined);
  const [checked, setChecked] = useState<Set<string>>(
    () => new Set(rows.flatMap((r) => r.targets.map((t) => cellId(r.key, t)))),
  );
  const [dirty, setDirty] = useState(false);

  const set = (ids: string[], on: boolean) => {
    setChecked((prev) => {
      const next = new Set(prev);
      ids.forEach((id) => (on ? next.add(id) : next.delete(id)));
      return next;
    });
    setDirty(true);
  };

  return (
    <form
      action={(fd) => {
        setDirty(false);
        return action(fd);
      }}
    >
      {!canEdit && (
        <p className="mb-4 rounded-lg bg-sunk px-3 py-2 text-sm text-ink-muted">
          보기만 할 수 있습니다. 공유 설정은 이 부서의 팀장 또는 관리자만 바꿀 수 있습니다.
        </p>
      )}

      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] border-collapse text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs text-ink-soft">
              <th scope="col" className="py-2.5 pr-3 font-medium">화면</th>
              {targets.map((t) => (
                <th key={t.id} scope="col" className="px-2 py-2.5 text-center font-medium whitespace-nowrap">
                  {t.name}
                </th>
              ))}
              <th scope="col" className="py-2.5 pl-2 text-right font-medium">
                <span className="sr-only">전체 선택</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const ids = targets.map((t) => cellId(r.key, t.id));
              const all = ids.every((id) => checked.has(id));
              return (
                <tr key={r.key} className="border-b border-line last:border-0">
                  <th scope="row" className="py-3 pr-3 text-left font-semibold text-ink">
                    {r.label}
                  </th>
                  {r.shareable ? (
                    <>
                      {targets.map((t) => {
                        const id = cellId(r.key, t.id);
                        return (
                          <td key={t.id} className="px-2 py-3 text-center">
                            <input
                              type="checkbox"
                              name={id}
                              checked={checked.has(id)}
                              disabled={!canEdit}
                              onChange={(e) => set([id], e.target.checked)}
                              aria-label={`${r.label} → ${t.name}`}
                              className="size-[18px] accent-brand-700 disabled:opacity-60"
                            />
                          </td>
                        );
                      })}
                      <td className="py-3 pl-2 text-right">
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => set(ids, !all)}
                            className="rounded-md border border-line-strong px-2 py-1 text-xs font-medium whitespace-nowrap text-ink-muted hover:bg-sunk"
                          >
                            {all ? "전체 해제" : "전체"}
                          </button>
                        )}
                      </td>
                    </>
                  ) : (
                    <td colSpan={targets.length + 1} className="py-3 text-xs text-ink-soft">
                      공유 불가 — 부서 안에서만 쓰는 화면입니다.
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {canEdit && (
        <div className="mt-5 flex flex-wrap items-center justify-end gap-3">
          {state?.error && <p role="alert" className="text-sm text-red-600">{state.error}</p>}
          {state?.ok && !dirty && <p role="status" className="text-sm text-teal-700 dark:text-teal-400">저장했습니다.</p>}
          {dirty && <p className="text-sm text-ink-soft">저장하지 않은 변경이 있습니다.</p>}
          <button type="submit" disabled={pending || !dirty} className={primaryButton}>
            {pending ? "저장 중…" : "공유 설정 저장"}
          </button>
        </div>
      )}
    </form>
  );
}
