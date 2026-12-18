"use client";

import { useState } from "react";
import { SampleMark } from "../../../../../components/ui";
import type { HomeNotice, NoticeKind } from "../../../../../lib/homeSample";

// 전사 공지 패널: 전체 · 전사 공지 · 전사 알림 탭. 고정 공지는 강조색.

const TABS: { key: "all" | NoticeKind; label: string }[] = [
  { key: "all", label: "전체" },
  { key: "공지", label: "전사 공지" },
  { key: "알림", label: "전사 알림" },
];

export function NoticePanel({ notices }: { notices: HomeNotice[] }) {
  const [tab, setTab] = useState<(typeof TABS)[number]["key"]>("all");
  const shown = notices.filter((n) => tab === "all" || n.kind === tab);

  return (
    <section className="rounded-2xl border border-line bg-surface p-5">
      <div className="mb-2 flex items-center gap-2">
        <h2 className="text-[15px] font-bold text-ink">공지</h2>
        <SampleMark />
      </div>
      <div role="tablist" aria-label="공지 종류" className="mb-2 flex gap-4 border-b border-line text-sm">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => setTab(t.key)}
            className={`-mb-px border-b-2 pb-2 ${tab === t.key ? "border-ink font-semibold text-ink" : "border-transparent text-ink-soft hover:text-ink"}`}
          >
            {t.label}
          </button>
        ))}
      </div>
      {shown.length ? (
        <ul>
          {shown.map((n) => (
            <li key={n.title} className="py-2.5">
              <p className={`text-sm text-ink ${n.pinned ? "font-semibold" : "font-medium"}`}>
                {n.pinned && <span className="mr-1.5 rounded bg-status-progress-bg px-1.5 py-px text-[11px] font-semibold text-status-progress">고정</span>}
                {n.kind === "공지" ? `[공지] ${n.title}` : n.title}
              </p>
              <p className="mt-0.5 text-xs text-ink-soft tabular-nums">
                {n.author} · {n.date} · 전사 {n.kind}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="py-4 text-sm text-ink-soft">새 글이 없습니다.</p>
      )}
    </section>
  );
}
