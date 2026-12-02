"use client";

import { useActionState, useState } from "react";
import { checkPassword } from "../../../lib/passwordRules";
import { setFirstPassword } from "../actions";
import { labelClass, LockIcon, PasswordField, primaryButtonClass } from "./fields";

export default function FirstLoginForm({ email }: { email: string }) {
  const [state, action, pending] = useActionState(setFirstPassword, undefined);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const rules = checkPassword(password, confirm, email);
  const allOk = rules.every((r) => r.ok);

  return (
    <form action={action} className="flex flex-col">
      {/* Lets password managers save the new password under the right account. */}
      <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />

      <h2 className="mb-5 font-bold text-slate-900">새 비밀번호 만들기</h2>

      <label htmlFor="new-password" className={labelClass}>
        새 비밀번호
      </label>
      <PasswordField
        icon={LockIcon}
        id="new-password"
        name="password"
        autoComplete="new-password"
        required
        placeholder="새 비밀번호"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />

      <label htmlFor="confirm-password" className={`mt-5 ${labelClass}`}>
        새 비밀번호 확인
      </label>
      <PasswordField
        reveal={false}
        id="confirm-password"
        name="confirm"
        autoComplete="new-password"
        required
        placeholder="한 번 더 입력"
        value={confirm}
        onChange={(e) => setConfirm(e.target.value)}
      />

      <ul aria-label="비밀번호 조건" className="mt-4 grid grid-cols-[2fr_3fr] gap-x-3 gap-y-2 text-[13px] whitespace-nowrap">
        {rules.map((r) => (
          <li key={r.id} className={`flex items-center gap-2 ${r.ok ? "text-[#1d6f86]" : "text-slate-500"}`}>
            {r.ok ? (
              <svg aria-hidden width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M2 6.5 5 9l5-6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            ) : (
              <span aria-hidden className="mx-1 size-1 rounded-full bg-[#1d6f86]" />
            )}
            {r.label}
            <span className="sr-only">{r.ok ? "(충족)" : "(미충족)"}</span>
          </li>
        ))}
      </ul>

      {state?.error && (
        <p role="alert" className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {state.error}
        </p>
      )}

      <button type="submit" disabled={!allOk || pending} className={`mt-5 ${primaryButtonClass}`}>
        {pending ? "저장 중…" : "비밀번호 바꾸고 시작하기"}
      </button>
    </form>
  );
}
