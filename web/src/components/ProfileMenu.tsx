"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { logout } from "../app/(auth)/actions";
import { Icon } from "./shell/Icon";

type Props = {
  name: string;
  title: string;
  email: string;
  roleLabel: string;
  team: string;
  ext: string;
  isAdmin: boolean;
  mode: "work" | "admin";
};

export default function ProfileMenu({ name, title, email, roleLabel, team, ext, isAdmin, mode }: Props) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  // Close on outside click or Escape.
  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const avatar = (size: string) => (
    <span aria-hidden className={`flex shrink-0 items-center justify-center rounded-full font-bold text-white ${isAdmin ? "bg-admin-500" : "bg-brand-700"} ${size}`}>
      {name.slice(0, 1)}
    </span>
  );

  const teamName = team.split(" › ").pop() || "전사";
  // 관리자 = 권한이 큰 상태 → role shown in admin red.
  const role = isAdmin ? <span className="font-semibold text-admin-600 dark:text-admin-300">{roleLabel}</span> : roleLabel;
  const rows = [
    { label: "권한", value: role },
    { label: "소속", value: team || "—" },
    { label: "내선", value: ext || "—" },
  ];

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex items-center gap-2.5 rounded-xl py-1 pr-2 pl-1 hover:bg-sunk"
      >
        {avatar("size-10 text-base")}
        <span className="hidden text-left leading-tight md:block">
          <span className="block text-[15px] font-bold text-ink">{name}</span>
          <span className="block text-xs text-ink-soft">
            {role} · {teamName}
          </span>
        </span>
      </button>

      {open && (
        <div role="menu" className="absolute right-0 z-50 mt-2 w-72 overflow-hidden rounded-xl border border-line bg-surface shadow-lg">
          <div className="flex items-center gap-3 border-b border-line p-4">
            {avatar("size-11 text-base")}
            <div className="min-w-0">
              <p className="truncate font-semibold text-ink">
                {name} <span className="font-normal text-ink-soft">{title}</span>
              </p>
              <p className="truncate text-xs text-ink-soft">{email}</p>
            </div>
          </div>

          <dl className="space-y-2 p-4 text-sm">
            {rows.map((r) => (
              <div key={r.label} className="flex justify-between gap-4">
                <dt className="text-ink-soft">{r.label}</dt>
                <dd className="truncate text-right font-medium text-ink">{r.value}</dd>
              </div>
            ))}
          </dl>

          <div className="border-t border-line p-2">
            {isAdmin && mode === "work" && (
              <Link
                href="/admin"
                role="menuitem"
                onClick={() => setOpen(false)}
                className="mb-1 flex items-center gap-2 rounded-lg bg-admin-50 px-3 py-2 text-sm font-semibold text-admin-600 hover:bg-admin-100 dark:bg-admin-900 dark:text-admin-200 dark:hover:bg-admin-800"
              >
                <Icon name="shield" className="size-4" />
                관리자 모드로 전환
              </Link>
            )}
            {isAdmin && mode === "admin" && team && (
              <Link
                href="/"
                role="menuitem"
                onClick={() => setOpen(false)}
                className="mb-1 flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-ink-muted hover:bg-sunk"
              >
                <Icon name="briefcase" className="size-4" />
                내 업무로 돌아가기
              </Link>
            )}
            <form action={logout}>
              <button
                type="submit"
                role="menuitem"
                className="w-full rounded-lg px-3 py-2 text-left text-sm font-medium text-status-late hover:bg-sunk dark:text-admin-300"
              >
                로그아웃
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
