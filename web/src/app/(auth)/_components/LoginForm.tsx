"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { login } from "../actions";
import { labelClass, LockIcon, PasswordField, primaryButtonClass, TextField, UserIcon } from "./fields";

const SAVED_ID_KEY = "v119_saved_id";

export default function LoginForm() {
  const [state, action, pending] = useActionState(login, undefined);
  const [remember, setRemember] = useState(true);
  const [showReset, setShowReset] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);

  // Restore the saved ID (client-only, so it doesn't affect server rendering).
  useEffect(() => {
    const saved = localStorage.getItem(SAVED_ID_KEY);
    if (saved && emailRef.current && !emailRef.current.value) emailRef.current.value = saved;
  }, []);

  function onSubmit() {
    const email = emailRef.current?.value.trim() ?? "";
    if (remember && email) localStorage.setItem(SAVED_ID_KEY, email);
    else localStorage.removeItem(SAVED_ID_KEY);
  }

  return (
    <form action={action} onSubmit={onSubmit} className="flex flex-col">
      <label htmlFor="login-email" className={labelClass}>
        아이디
      </label>
      <TextField
        ref={emailRef}
        icon={UserIcon}
        id="login-email"
        name="email"
        type="email"
        autoComplete="email"
        required
        defaultValue={state?.email}
        placeholder="email@vision119.com"
      />

      <label htmlFor="login-password" className={`mt-5 ${labelClass}`}>
        비밀번호
      </label>
      <PasswordField icon={LockIcon} id="login-password" name="password" autoComplete="current-password" required placeholder="비밀번호" />

      <div className="mt-4 flex items-center justify-between text-sm">
        <label className="flex cursor-pointer items-center gap-2 text-slate-800">
          <input
            type="checkbox"
            checked={remember}
            onChange={(e) => setRemember(e.target.checked)}
            className="size-[18px] accent-[#1d6f86]"
          />
          아이디 저장
        </label>
        <button
          type="button"
          onClick={() => setShowReset((v) => !v)}
          aria-expanded={showReset}
          className="text-[#1d6f86] underline underline-offset-2 hover:text-[#155566]"
        >
          비밀번호 초기화
        </button>
      </div>
      {showReset && (
        <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
          비밀번호 초기화는 경영지원팀(내선 305)에 요청해 주세요.
        </p>
      )}

      {state?.error && (
        <p role="alert" className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {state.error}
        </p>
      )}

      <button type="submit" disabled={pending} className={`mt-5 ${primaryButtonClass}`}>
        {pending ? "로그인 중…" : "로그인"}
      </button>
    </form>
  );
}
