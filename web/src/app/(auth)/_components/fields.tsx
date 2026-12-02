"use client";

import { useState, type InputHTMLAttributes, type ReactNode } from "react";

export const labelClass = "mb-2 text-sm font-semibold text-ink";

export const primaryButtonClass =
  "h-11 rounded-lg bg-brand-700 font-bold text-white transition-colors hover:bg-brand-800 disabled:cursor-not-allowed disabled:bg-gray-300";

const boxClass =
  "flex h-11 items-center gap-3 rounded-lg border border-line-strong bg-sunk px-3.5 transition focus-within:border-brand-700 focus-within:bg-white focus-within:ring-2 focus-within:ring-brand-700/20";
const inputClass = "h-full min-w-0 flex-1 bg-transparent text-[15px] text-ink outline-none placeholder:text-gray-400";

type InputProps = InputHTMLAttributes<HTMLInputElement> & { icon?: ReactNode; ref?: React.Ref<HTMLInputElement> };

export function TextField({ icon, className, ...props }: InputProps) {
  return (
    <div className={boxClass}>
      {icon}
      <input {...props} className={`${inputClass} ${className ?? ""}`} />
    </div>
  );
}

/** Password input; `reveal` adds the eye button that shows/hides the value. */
export function PasswordField({ reveal = true, icon, ...props }: InputProps & { reveal?: boolean }) {
  const [shown, setShown] = useState(false);
  return (
    <div className={boxClass}>
      {icon}
      <input {...props} type={shown ? "text" : "password"} className={inputClass} />
      {reveal && (
        <button
          type="button"
          onClick={() => setShown((v) => !v)}
          aria-label={shown ? "비밀번호 숨기기" : "비밀번호 보기"}
          aria-pressed={shown}
          className="shrink-0 rounded p-0.5 text-ink-soft hover:text-ink"
        >
          <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
            <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
            <circle cx="12" cy="12" r="3" />
            {shown && <path d="M4 4l16 16" strokeLinecap="round" />}
          </svg>
        </button>
      )}
    </div>
  );
}

export const UserIcon = (
  <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="shrink-0 text-ink-soft">
    <circle cx="12" cy="8" r="4" />
    <path d="M4 20c0-4 3.6-6 8-6s8 2 8 6" strokeLinecap="round" />
  </svg>
);

export const LockIcon = (
  <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="shrink-0 text-ink-soft">
    <rect x="5" y="11" width="14" height="9" rx="2" />
    <path d="M8 11V8a4 4 0 0 1 8 0v3" />
  </svg>
);
