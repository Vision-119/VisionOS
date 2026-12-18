"use client";

import { useEffect, useRef, useState } from "react";
import { startPreview, stopPreview } from "../../lib/previewActions";
import { Icon } from "./Icon";

export type PreviewTeam = { id: string; name: string; parent?: string; division: boolean; single?: string };
export type PreviewState = { teamId: string; teamName: string; roleLabel: string } | null;

const roleButton =
  "rounded-md border border-line px-2 py-0.5 text-xs text-ink-muted hover:border-accent hover:bg-surface hover:text-ink";

/** 관리자: pick a department and a role, then browse the site as that department's staff. */
export default function PreviewPicker({ teams, preview, label = "직원 화면 보기" }: { teams: PreviewTeam[]; preview: PreviewState; label?: string }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => box.current && !box.current.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex items-center gap-1.5 rounded-md bg-white/15 px-2.5 py-1 text-xs font-semibold text-white ring-1 ring-white/40 hover:bg-white/25"
      >
        <Icon name="eye" className="size-3.5" />
        {label}
      </button>
      {open && (
        <div className="absolute right-0 z-40 mt-2 w-80 rounded-xl border border-line bg-surface p-3 text-sm text-ink shadow-lg">
          <p className="font-semibold">직원 화면 미리보기</p>
          <p className="mt-0.5 text-xs text-ink-soft">부서와 역할을 고르면 그 직원이 보는 메뉴·권한 그대로 사이트를 봅니다. 한 일은 내 이름으로 기록됩니다.</p>
          <ul className="mt-3 flex flex-col">
            {teams.map((t) => {
              const current = preview?.teamId === t.id;
              return (
                <li key={t.id} className={`flex items-center gap-2 rounded-lg px-2 py-1.5 ${current ? "bg-sunk" : "hover:bg-sunk"}`}>
                  <span className={`min-w-0 flex-1 truncate ${t.parent ? "pl-3 text-ink-muted" : "font-medium"}`}>
                    {t.parent ? "└ " : ""}
                    {t.name}
                  </span>
                  {t.division ? (
                    <button type="button" className={roleButton} onClick={() => startPreview(t.id, "leader")}>
                      본부장
                    </button>
                  ) : t.single ? (
                    <button type="button" className={roleButton} onClick={() => startPreview(t.id, "member")}>
                      {t.single}
                    </button>
                  ) : (
                    <>
                      <button type="button" className={roleButton} onClick={() => startPreview(t.id, "member")}>
                        팀원
                      </button>
                      <button type="button" className={roleButton} onClick={() => startPreview(t.id, "leader")}>
                        팀장
                      </button>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
          {preview && (
            <button
              type="button"
              onClick={() => stopPreview()}
              className="mt-3 w-full rounded-lg bg-admin-600 py-1.5 text-xs font-semibold text-white hover:bg-admin-700"
            >
              미리보기 끝내기 · 관리자 모드로
            </button>
          )}
        </div>
      )}
    </div>
  );
}
