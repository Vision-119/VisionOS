"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { login } from "../actions";
import { labelClass, LockIcon, PasswordField, primaryButtonClass, TextField, UserIcon } from "./fields";

const SAVED_ID_KEY = "v119_saved_id";
/** 「로그인 유지」 choice, also read by the Microsoft button (MicrosoftLoginLink). */
export const KEEP_LOGIN_KEY = "v119_keep_login";

export default function LoginForm() {
  const [state, action, pending] = useActionState(login, undefined);
  const [remember, setRemember] = useState(true);
  const [keep, setKeep] = useState(false);
  const [showReset, setShowReset] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);

  // Restore the saved ID (client-only, so it doesn't affect server rendering).
  useEffect(() => {
    const saved = localStorage.getItem(SAVED_ID_KEY);
    if (saved && emailRef.current && !emailRef.current.value) emailRef.current.value = saved;
    // Restoring a saved browser preference (client-only storage) after hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (localStorage.getItem(KEEP_LOGIN_KEY) === "1") setKeep(true);
  }, []);

  function onKeepChange(on: boolean) {
    setKeep(on);
    if (on) localStorage.setItem(KEEP_LOGIN_KEY, "1");
    else localStorage.removeItem(KEEP_LOGIN_KEY);
  }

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
        <div className="flex items-center gap-4">
          <label className="flex cursor-pointer items-center gap-2 text-ink">
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
              className="size-4.5 accent-brand-700"
            />
            아이디 저장
          </label>
          <label
            className="flex cursor-pointer items-center gap-2 text-ink"
            title="30일 동안 로그인 상태를 유지합니다. 여러 사람이 쓰는 PC에서는 켜지 마세요."
          >
            <input
              type="checkbox"
              name="remember"
              checked={keep}
              onChange={(e) => onKeepChange(e.target.checked)}
              className="size-4.5 accent-brand-700"
            />
            로그인 유지
          </label>
        </div>
        <button
          type="button"
          onClick={() => setShowReset((v) => !v)}
          aria-expanded={showReset}
          className="text-brand-700 underline underline-offset-2 hover:text-brand-800"
        >
          비밀번호 초기화
        </button>
      </div>
      {showReset && (
        <p className="mt-2 rounded-lg bg-sunk px-3 py-2 text-xs text-ink-muted">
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
