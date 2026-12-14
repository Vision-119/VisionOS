"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "../../../../../components/shell/Icon";
import { QUICK_ACTIONS, type QuickAction } from "../../../../../lib/homeSample";
import { ServerSearchDialog } from "./ServerSearchDialog";

// 홈 맨 위 큰 검색창: 할 일을 바로 찾거나(화면·스킬), AI 에게 묻는다.
// AI 대화는 아직 연결 전이라 질문을 복사해 Claude 에 붙여 넣도록 안내한다.

const norm = (s: string) => s.normalize("NFC").toLowerCase().replace(/\s+/g, "");

function matches(a: QuickAction, q: string) {
  const n = norm(q);
  return !n || norm(a.label).includes(n) || norm(a.keywords).includes(n);
}

export function CommandBar({ serverFolder }: { serverFolder?: string }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [toast, setToast] = useState("");
  const [serverSearch, setServerSearch] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const results = useMemo(() => QUICK_ACTIONS.filter((a) => matches(a, q)).slice(0, 6), [q]);
  const askAi = q.trim().length > 0;
  // 목록 = 찾은 일들 + (입력이 있으면) 맨 끝 「AI에게 묻기」
  const count = results.length + (askAi ? 1 : 0);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  function say(msg: string) {
    setToast(msg);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(""), 3500);
  }

  async function copy(text: string, msg: string) {
    try {
      await navigator.clipboard.writeText(text);
      say(msg);
    } catch {
      say("복사하지 못했습니다. 직접 Claude에 입력하세요.");
    }
  }

  function run(i: number) {
    const a = results[i];
    if (a?.href) {
      router.push(a.href);
    } else if (a?.app) {
      setServerSearch(true);
    } else if (a?.prompt) {
      void copy(a.prompt, `「${a.prompt}」를 복사했습니다. Claude 데스크톱에 붙여 넣으면 스킬이 실행됩니다.`);
    } else if (askAi) {
      void copy(q.trim(), "질문을 복사했습니다. AI 대화는 준비 중이라 지금은 Claude에 붙여 넣어 물어보세요.");
    }
    setOpen(false);
  }

  function onKey(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((i) => (count ? (i + 1) % count : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => (count ? (i - 1 + count) % count : 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (count) run(Math.min(active, count - 1));
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  }

  const shortcuts = QUICK_ACTIONS.filter((a) => a.href || a.app || a.prompt).slice(0, 8);

  return (
    <section aria-label="검색과 바로가기" className="mx-auto max-w-3xl">
      <div className="relative">
        <div className="flex items-center gap-3 rounded-full border-2 border-brand-500 bg-surface px-5 py-3 shadow-sm focus-within:shadow-md">
          <Icon name="search" className="size-5 text-brand-600" />
          <input
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setActive(0);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onBlur={() => setTimeout(() => setOpen(false), 120)}
            onKeyDown={onKey}
            placeholder="할 일을 찾거나 AI에게 물어보세요 — 예: 견적서, 새 사업 등록"
            aria-label="할 일 찾기 또는 AI에게 묻기"
            role="combobox"
            aria-expanded={open && count > 0}
            aria-controls="command-results"
            className="min-w-0 flex-1 bg-transparent text-[17px] text-ink outline-none placeholder:text-ink-soft"
          />
          <button
            type="button"
            onClick={() => (askAi ? run(results.length) : say("궁금한 것을 입력한 뒤 눌러 주세요."))}
            className="flex shrink-0 items-center gap-1.5 rounded-full bg-brand-50 px-3.5 py-1.5 text-sm font-semibold text-brand-700 hover:bg-brand-100 dark:bg-brand-900/40 dark:text-brand-200"
          >
            ✦ AI
          </button>
        </div>

        {open && count > 0 && (
          <ul
            id="command-results"
            role="listbox"
            className="absolute inset-x-0 top-full z-20 mt-2 overflow-hidden rounded-2xl border border-line bg-surface py-1 shadow-lg"
          >
            {results.map((a, i) => (
              <li key={a.label} role="option" aria-selected={i === active}>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => run(i)}
                  onMouseEnter={() => setActive(i)}
                  className={`flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm ${i === active ? "bg-sunk" : ""}`}
                >
                  <Icon name={a.icon} className="size-4 text-brand-700 dark:text-brand-300" />
                  <span className="flex-1 font-medium text-ink">{a.label}</span>
                  <span className="text-xs text-ink-soft">{a.href ? "바로 가기" : a.app ? "PC 프로그램" : "Claude 스킬"}</span>
                </button>
              </li>
            ))}
            {askAi && (
              <li role="option" aria-selected={active === results.length}>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => run(results.length)}
                  onMouseEnter={() => setActive(results.length)}
                  className={`flex w-full items-center gap-3 border-t border-line px-4 py-2.5 text-left text-sm ${active === results.length ? "bg-sunk" : ""}`}
                >
                  <span aria-hidden className="w-4 text-center text-brand-600">✦</span>
                  <span className="flex-1 truncate text-ink">
                    AI에게 묻기: <span className="font-medium">{q.trim()}</span>
                  </span>
                  <span className="text-xs text-ink-soft">준비 중</span>
                </button>
              </li>
            )}
          </ul>
        )}
      </div>

      <ul aria-label="바로 가기" className="mt-5 flex flex-wrap justify-center gap-x-5 gap-y-3">
        {shortcuts.map((a) => {
          const chip = "group flex w-16 flex-col items-center gap-1.5";
          const tile = (
            <>
              <span className="grid size-12 place-items-center rounded-2xl border border-line bg-surface shadow-xs group-hover:border-brand-500">
                <Icon name={a.icon} className="size-5 text-brand-700 dark:text-brand-300" />
              </span>
              <span className="text-xs text-ink-muted">{a.label.replace(" 만들기", "")}</span>
            </>
          );
          return (
            <li key={a.label}>
              {a.href ? (
                <Link href={a.href} className={chip}>
                  {tile}
                </Link>
              ) : a.app ? (
                <button type="button" onClick={() => setServerSearch(true)} className={chip}>
                  {tile}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void copy(a.prompt ?? "", `「${a.prompt}」를 복사했습니다. Claude 데스크톱에 붙여 넣으면 스킬이 실행됩니다.`)}
                  title="Claude 스킬 문장 복사"
                  className={chip}
                >
                  {tile}
                </button>
              )}
            </li>
          );
        })}
      </ul>

      <ServerSearchDialog open={serverSearch} folder={serverFolder} onClose={() => setServerSearch(false)} />

      <p role="status" aria-live="polite" className="mt-2 min-h-5 text-center text-xs text-brand-700 dark:text-brand-300">
        {toast}
      </p>
    </section>
  );
}
