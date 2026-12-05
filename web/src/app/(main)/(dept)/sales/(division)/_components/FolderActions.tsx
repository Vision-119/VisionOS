"use client";

import { useEffect, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { secondaryButton } from "../../../../../../components/ui";
import { visionFolderHref } from "../../../../../../lib/sales/folderLink";
import { linkCandidateAction } from "../actions";

/* 드라이브 글자 설정: localStorage "vos.drive" (기본 Z:). useSyncExternalStore 로 서버·클라이언트 렌더를 맞춘다. */
const DRIVE_KEY = "vos.drive";
const listeners = new Set<() => void>();
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
};
const getDrive = () => localStorage.getItem(DRIVE_KEY) || "Z:";
const setDrive = (v: string) => {
  localStorage.setItem(DRIVE_KEY, v);
  listeners.forEach((cb) => cb());
};
const useDrive = () => useSyncExternalStore(subscribe, getDrive, () => "Z:");

const LEADING_DRIVE = /^[A-Za-z]:/;
const normalizeDrive = (s: string) => {
  const m = s.trim().match(/^([A-Za-z]):?$/);
  return m ? `${m[1].toUpperCase()}:` : null;
};

/** 폴더 만들기 프롬프트 (명세 §2.3). */
export const folderPrompt = (p: { id: string; typeName: string; client: string; name: string; contractNo: string | null }) =>
  `/02-영업본부팀:02-sales-project 로 사업 폴더를 만들어 줘. VISION OS 사업 ID: ${p.id} · 유형: ${p.typeName} · 발주처: ${p.client} · 사업명: ${p.name} · 계약번호: ${p.contractNo ?? "(없음)"}. 폴더를 만든 뒤 그 폴더에 _vos.json 을 {"vos_project_id":"${p.id}","v":1} 내용으로 저장해 줘.`;

export function FolderActions({
  id,
  typeName,
  client,
  name,
  contractNo,
  folderLink,
  nasPath,
  candidatePath,
  canWrite,
}: {
  id: string;
  typeName: string;
  client: string;
  name: string;
  contractNo: string | null;
  folderLink: "pending" | "linked" | "candidate";
  nasPath: string | null;
  candidatePath: string | null;
  canWrite: boolean;
}) {
  const drive = useDrive();
  const [toast, setToast] = useState<{ text: string; bad?: boolean } | null>(null);
  const [pending, start] = useTransition();

  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const say = (text: string, bad = false) => {
    clearTimeout(timer.current);
    setToast({ text, bad });
    timer.current = setTimeout(() => setToast(null), 4000);
  };
  const copy = async (text: string, ok: string) => {
    try {
      await navigator.clipboard.writeText(text);
      say(ok);
    } catch {
      say("복사하지 못했습니다. 브라우저 권한을 확인하세요.", true);
    }
  };

  const withDrive = (p: string) => p.replace(LEADING_DRIVE, drive);

  return (
    <div className="grid gap-3 text-sm">
      {folderLink === "linked" && nasPath && (
        <div className="grid gap-2">
          <p className="rounded-lg bg-sunk px-3 py-2 font-mono text-xs break-all text-ink">{withDrive(nasPath)}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={secondaryButton} onClick={() => copy(withDrive(nasPath), "경로를 복사했습니다.")}>
              경로 복사
            </button>
            <a className={secondaryButton} href={visionFolderHref(nasPath)}>
              폴더 열기
            </a>
          </div>
          <p className="text-xs text-ink-soft">「폴더 열기」는 도우미가 설치된 PC에서만 열립니다. 안 열리면 경로를 복사해 탐색기에 붙여 넣으세요.</p>
        </div>
      )}

      {folderLink === "linked" && !nasPath && <p className="text-ink-muted">연결된 폴더 경로가 없습니다.</p>}

      {folderLink === "pending" && (
        <div className="grid gap-2">
          <p className="text-ink-muted">아직 연결된 폴더가 없습니다.</p>
          <div>
            <button
              type="button"
              className={secondaryButton}
              onClick={() => copy(folderPrompt({ id, typeName, client, name, contractNo }), "프롬프트를 복사했습니다. Claude 데스크톱에 붙여 넣으세요.")}
            >
              Claude에서 폴더 만들기
            </button>
          </div>
        </div>
      )}

      {folderLink === "candidate" && (
        <div className="grid gap-2">
          <p className="text-ink-muted">비슷한 폴더를 찾았습니다. 맞는지 확인하세요.</p>
          {candidatePath && <p className="rounded-lg bg-status-progress-bg px-3 py-2 font-mono text-xs break-all text-status-progress">{withDrive(candidatePath)}</p>}
          {canWrite && (
            <div>
              <button
                type="button"
                disabled={pending}
                className={secondaryButton}
                onClick={() =>
                  start(async () => {
                    const r = await linkCandidateAction(id);
                    say(r?.error ?? "폴더를 연결했습니다.", !!r?.error);
                  })
                }
              >
                {pending ? "연결 중…" : "이 폴더로 연결"}
              </button>
            </div>
          )}
        </div>
      )}

      <label className="flex items-center gap-2 text-xs text-ink-soft">
        내 PC의 서버 드라이브
        <input
          defaultValue={drive}
          key={drive}
          maxLength={2}
          aria-label="서버 드라이브 글자"
          onBlur={(e) => {
            const d = normalizeDrive(e.target.value);
            if (d) setDrive(d);
            else e.target.value = drive;
          }}
          className="h-7 w-12 rounded border border-line-strong bg-surface px-2 text-center text-ink"
        />
      </label>

      <p role="status" className={`min-h-4 text-xs font-semibold ${toast?.bad ? "text-status-late" : "text-brand-700 dark:text-brand-300"}`}>
        {toast?.text ?? ""}
      </p>
    </div>
  );
}
