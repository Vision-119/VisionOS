"use client";

import { useActionState } from "react";
import type { AccessLevel } from "../../../types";
import { createUserAction, resetPasswordAction, updateUserAction, type AdminFormState } from "../actions";

export type TeamOption = { id: string; label: string };
export type UserRowData = {
  id: string;
  name: string;
  title: string;
  email: string;
  ext: string;
  level: AccessLevel;
  teamId: string | null;
  status: "active" | "leave" | "retired";
  company: string | null;
  hasPassword: boolean;
  lastLoginAt: string | null;
  isSelf: boolean;
};

const LEVEL_OPTIONS: [AccessLevel, string][] = [
  ["member", "멤버"],
  ["leader", "팀장 (본부장)"],
  ["admin", "관리자"],
  ["super_admin", "수퍼관리자"],
];
const ADMIN_LEVELS: AccessLevel[] = ["admin", "super_admin"];
/** A 관리자 (not 수퍼) only picks 멤버·팀장; the server checks the same rule. */
const levelOptions = (superAdmin: boolean) => LEVEL_OPTIONS.filter(([l]) => superAdmin || !ADMIN_LEVELS.includes(l));
const STATUS_OPTIONS = [
  ["active", "재직"],
  ["leave", "휴직"],
  ["retired", "퇴사"],
] as const;

const field = "h-9 rounded-lg border border-line-strong bg-surface px-2 text-sm text-ink";
const button = "h-9 rounded-lg border border-line-strong px-3 text-xs font-semibold hover:bg-sunk disabled:opacity-50";

function Note({ state }: { state: AdminFormState }) {
  if (!state) return null;
  return <p className={`mt-1 text-xs ${state.error ? "text-status-late" : "text-status-done"}`}>{state.error ?? state.ok}</p>;
}

const COMPANY: Record<string, string> = { VISION: "비전", SOGONG: "소공", UDPSYS: "유디피시스" };

export function UserRow({ u, teams, superAdmin }: { u: UserRowData; teams: TeamOption[]; superAdmin: boolean }) {
  const [state, save, saving] = useActionState(updateUserAction.bind(null, u.id), undefined);
  const [resetState, reset, resetting] = useActionState(resetPasswordAction.bind(null, u.id), undefined);
  const formId = `user-${u.id}`;
  // 관리자·수퍼관리자 rows are read-only for a 관리자 (and your own level and status are never editable).
  const locked = !superAdmin && ADMIN_LEVELS.includes(u.level);
  return (
    <tr className={u.status === "retired" ? "opacity-60" : ""}>
      <td className="py-2 pr-3 align-top">
        <p className="font-medium">
          {u.name} <span className="font-normal text-ink-soft">{u.title}</span>
        </p>
        <p className="text-xs text-ink-soft">
          {u.email}
          {u.ext && ` · 내선 ${u.ext}`}
          {u.company && ` · ${COMPANY[u.company] ?? u.company}`}
        </p>
        <p className="text-xs text-ink-soft">
          {u.hasPassword ? "비밀번호 설정됨" : "첫 로그인 전"}
          {u.lastLoginAt && ` · 마지막 로그인 ${u.lastLoginAt.slice(0, 10)}`}
        </p>
      </td>
      <td className="py-2 pr-3 align-top">
        {locked ? (
          <span className="text-sm">{LEVEL_OPTIONS.find(([l]) => l === u.level)?.[1]}</span>
        ) : (
          <select form={formId} name="level" defaultValue={u.level} className={field} disabled={u.isSelf}>
            {(u.isSelf ? LEVEL_OPTIONS : levelOptions(superAdmin)).map(([l, label]) => (
              <option key={l} value={l}>
                {label}
              </option>
            ))}
          </select>
        )}
        {u.isSelf && <input type="hidden" form={formId} name="level" value={u.level} />}
      </td>
      <td className="py-2 pr-3 align-top">
        <select form={formId} name="teamId" defaultValue={u.teamId ?? ""} className={field} disabled={locked}>
          <option value="">— 없음</option>
          {teams.map((t) => (
            <option key={t.id} value={t.id}>
              {t.label}
            </option>
          ))}
        </select>
      </td>
      <td className="py-2 pr-3 align-top">
        <select form={formId} name="status" defaultValue={u.status} className={field} disabled={u.isSelf || locked}>
          {STATUS_OPTIONS.map(([s, l]) => (
            <option key={s} value={s}>
              {l}
            </option>
          ))}
        </select>
        {u.isSelf && <input type="hidden" form={formId} name="status" value={u.status} />}
      </td>
      <td className="py-2 text-right align-top">
        <div className={`flex justify-end gap-2 ${locked ? "hidden" : ""}`}>
          <form id={formId} action={save}>
            <button type="submit" className={button} disabled={saving}>
              저장
            </button>
          </form>
          {u.hasPassword && !u.isSelf && (
            <form
              action={reset}
              onSubmit={(e) => {
                if (!window.confirm(`${u.name} 님의 비밀번호를 초기화할까요?`)) e.preventDefault();
              }}
            >
              <button type="submit" className={button} disabled={resetting}>
                비밀번호 초기화
              </button>
            </form>
          )}
        </div>
        <Note state={state ?? resetState} />
      </td>
    </tr>
  );
}

export function AddUserForm({ teams, superAdmin }: { teams: TeamOption[]; superAdmin: boolean }) {
  const [state, add, adding] = useActionState(createUserAction, undefined);
  return (
    <form action={add} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <label className="grid gap-1 text-xs text-ink-soft">
        이메일 (로그인 주소)
        <input name="email" type="email" required className={field} />
      </label>
      <label className="grid gap-1 text-xs text-ink-soft">
        이름
        <input name="name" required className={field} />
      </label>
      <label className="grid gap-1 text-xs text-ink-soft">
        직급
        <input name="position" placeholder="예: 주임" className={field} />
      </label>
      <label className="grid gap-1 text-xs text-ink-soft">
        내선번호
        <input name="ext" className={field} />
      </label>
      <label className="grid gap-1 text-xs text-ink-soft">
        소속
        <select name="teamId" defaultValue="" className={field}>
          <option value="">— 없음 (관리자만)</option>
          {teams.map((t) => (
            <option key={t.id} value={t.id}>
              {t.label}
            </option>
          ))}
        </select>
      </label>
      <label className="grid gap-1 text-xs text-ink-soft">
        권한 등급
        <select name="level" defaultValue="member" className={field}>
          {levelOptions(superAdmin).map(([l, label]) => (
            <option key={l} value={l}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <div className="sm:col-span-2 lg:col-span-3">
        <button type="submit" disabled={adding} className="h-10 rounded-lg bg-button px-4 text-sm font-semibold text-button-ink hover:bg-button-hover disabled:opacity-50">
          직원 추가
        </button>
        <Note state={state} />
      </div>
    </form>
  );
}
