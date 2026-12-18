"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "../../../../../components/shell/Icon";
import { SERVER_SEARCH_SETUP } from "../../../../../lib/homeSample";
import type { FileHit } from "../../../../../lib/repo/files";
import { visionFolderHref } from "../../../../../lib/sales/folderLink";
import { searchServerFiles, serverIndexInfo, type ServerSearchState } from "./serverSearchActions";

// 「서버 검색」 팝업: 회사 서버 폴더·파일 목록(DB file_entry)을 VISION OS 안에서 찾는다.
// - 결과 행 열기: visionfolder: 링크 (영업관리보드 도우미가 폴더를 열거나 파일을 선택해 보여 줌)
// - 검색기에서 열기: vsfind:// 링크 (PC 의 서버 자료 검색기, 엑셀 저장·큰 목록용)
//   vsfind 의 dept 는 검색기를 이 PC 에서 처음 열 때만 검색 위치로 쓴다.

const EXAMPLES = ["평택시청", "안성천 현장실사", "착수계", "보안등"];
const MAX_QUERY = 200;
const DEBOUNCE_MS = 300;

export const serverSearchUrl = (q: string, dept?: string, path?: string) => {
  const params = new URLSearchParams();
  const t = q.trim().slice(0, MAX_QUERY);
  if (t) params.set("q", t);
  if (path) params.set("path", path);
  if (dept) params.set("dept", dept);
  const qs = params.toString().replace(/\+/g, "%20");
  return qs ? `vsfind://search?${qs}` : "vsfind://open";
};

const parentOf = (p: string) => p.slice(0, Math.max(p.lastIndexOf("\\"), 0));
/** 화면·복사용 경로. DB 경로는 드라이브 글자가 없어서 대부분의 PC 에 맞는 Z: 를 붙인다. */
const withDrive = (p: string) => "Z:" + p;
const kindOf = (h: FileHit) => (h.isDir ? "폴더" : h.ext ? h.ext.toUpperCase() : "파일");

function formatSize(b: number | null) {
  if (b == null) return "";
  if (b >= 1024 ** 3) return `${(b / 1024 ** 3).toFixed(1)} GB`;
  if (b >= 1024 ** 2) return `${(b / 1024 ** 2).toFixed(1)} MB`;
  if (b >= 1024) return `${Math.round(b / 1024).toLocaleString()} KB`;
  return `${b} B`;
}

const dateFmt = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
const formatDate = (iso: string | null) => (iso ? dateFmt.format(new Date(iso)) : "");

type Mode = "all" | "dirs" | "files";

export function ServerSearchDialog({
  open,
  initialQuery = "",
  folder,
  onClose,
}: {
  open: boolean;
  initialQuery?: string;
  /** 이 사람 부서의 Z: 맨 위 폴더 (예: 05.생산팀). 검색기를 처음 열 때 쓴다. */
  folder?: string;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const reqId = useRef(0);
  const [q, setQ] = useState(initialQuery);
  const [year, setYear] = useState<number | null>(null);
  const [mode, setMode] = useState<Mode>("all");
  const [inPath, setInPath] = useState(false);
  // 마지막으로 끝난 검색 (조건 key 와 결과). 지금 조건과 key 가 다르면 「찾는 중」.
  const [done, setDone] = useState<{ key: string; r: ServerSearchState } | null>(null);
  const [info, setInfo] = useState<{ years: number[]; seenAt: string | null; count: number } | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [note, setNote] = useState("");

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      setQ(initialQuery);
      setNote("");
      d.showModal();
      setTimeout(() => input.current?.focus(), 0);
      if (!info) void serverIndexInfo().then((i) => i && setInfo(i));
    } else if (!open && d.open) {
      d.close();
    }
  }, [open, initialQuery, info]);

  const term = q.trim();
  const key = JSON.stringify([term, year, mode, inPath]);

  // 입력이 멈추면 검색. 늦게 온 이전 응답은 버린다.
  useEffect(() => {
    const id = ++reqId.current;
    if (!open || !term) return;
    const t = setTimeout(() => {
      void searchServerFiles({ q: term, year, mode, inPath }).then((r) => {
        if (id !== reqId.current) return;
        setDone({ key, r });
        setSelected(null);
      });
    }, DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [key, term, year, mode, inPath, open]);

  const result = term ? (done?.r ?? null) : null;
  const loading = Boolean(term) && done?.key !== key;

  function openInExplorer(h: FileHit) {
    window.location.assign(visionFolderHref(h.path));
    setNote("폴더를 여는 중… 열리지 않으면 아래 「폴더가 열리지 않나요?」를 보세요.");
  }

  async function copyPath(h: FileHit) {
    try {
      await navigator.clipboard.writeText(withDrive(h.path));
      setNote(`경로를 복사했습니다: ${withDrive(h.path)}`);
    } catch {
      setNote("복사하지 못했습니다.");
    }
  }

  function openInTool(term: string, path?: string) {
    window.location.assign(serverSearchUrl(term, folder, path));
    setNote("서버 자료 검색기를 여는 중… 브라우저가 “열까요?” 하고 물으면 열기를 누르세요.");
  }

  async function copySetup() {
    try {
      await navigator.clipboard.writeText(SERVER_SEARCH_SETUP);
      setNote("등록 파일 경로를 복사했습니다. 탐색기 주소창에 붙여 넣으세요.");
    } catch {
      setNote("복사하지 못했습니다.");
    }
  }

  const rows = result?.ok ? result.rows : [];
  const field = "rounded-lg border border-line bg-surface px-2.5 py-2 text-sm outline-none focus:border-brand-500";

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      aria-labelledby="server-search-title"
      className="m-auto w-[min(80rem,calc(100vw-2rem))] rounded-2xl border border-line bg-surface p-0 text-ink shadow-xl backdrop:bg-black/40"
    >
      <div className="flex max-h-[calc(100dvh-2rem)] flex-col p-5 sm:p-6">
        {/* 제목 */}
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700 dark:bg-brand-900/40 dark:text-brand-200">
            <Icon name="search" className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="server-search-title" className="text-lg font-bold">
              서버 검색
            </h2>
            <p className="mt-0.5 text-sm text-ink-muted">
              회사 서버(Z:)의 폴더·파일을 사업명·회사명·파일명으로 찾습니다.
              {info && (
                <span className="text-ink-soft">
                  {" "}
                  · 목록 {info.count.toLocaleString()}개{info.seenAt && ` · ${formatDate(info.seenAt).slice(0, 10)} 기준`}
                </span>
              )}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="닫기" className="rounded-lg p-1.5 text-ink-soft hover:bg-sunk hover:text-ink">
            ✕
          </button>
        </div>

        {/* 검색 조건 */}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <div className="flex min-w-[14rem] flex-1 items-center gap-2 rounded-xl border-2 border-brand-500 px-3 py-1.5">
            <Icon name="search" className="size-4 text-brand-600" />
            <input
              ref={input}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              maxLength={MAX_QUERY}
              placeholder="예: 평택시청 / 안성천 현장실사 (띄어쓰기 = 모두 포함)"
              aria-label="찾을 사업명·회사명·파일명"
              className="min-w-0 flex-1 bg-transparent py-1 text-[15px] outline-none"
            />
          </div>
          <select value={year ?? ""} onChange={(e) => setYear(e.target.value ? Number(e.target.value) : null)} aria-label="연도" className={field}>
            <option value="">전체 연도</option>
            {info?.years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
          <select value={mode} onChange={(e) => setMode(e.target.value as Mode)} aria-label="종류" className={field}>
            <option value="all">전체</option>
            <option value="dirs">폴더만</option>
            <option value="files">파일만</option>
          </select>
          <label className="flex items-center gap-1.5 text-sm text-ink-muted">
            <input type="checkbox" checked={inPath} onChange={(e) => setInPath(e.target.checked)} className="size-4 accent-brand-600" />
            상위 경로 포함
          </label>
          <button type="button" onClick={() => openInTool(q)} className="rounded-lg border border-line px-3 py-2 text-sm hover:border-brand-500" title="PC 의 서버 자료 검색기에서 열기 (엑셀 저장 등)">
            검색기에서 열기
          </button>
        </div>

        {/* 결과 */}
        <div className="mt-3 min-h-0 flex-1 overflow-auto rounded-xl border border-line">
          {!q.trim() ? (
            <div className="p-6 text-sm text-ink-muted">
              <p>찾을 사업명, 회사명, 파일명을 입력하세요.</p>
              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                <span className="text-xs text-ink-soft">예시</span>
                {EXAMPLES.map((ex) => (
                  <button
                    key={ex}
                    type="button"
                    onClick={() => {
                      setQ(ex);
                      input.current?.focus();
                    }}
                    className="rounded-full border border-line px-2.5 py-0.5 text-xs text-ink-muted hover:border-brand-500 hover:text-brand-700"
                  >
                    {ex}
                  </button>
                ))}
              </div>
              <ul className="mt-4 space-y-1 text-xs leading-relaxed">
                <li>• 띄어쓰기로 여러 단어를 넣으면 모두 들어간 항목만 찾습니다.</li>
                <li>• 「상위 경로 포함」을 켜면 폴더 경로 전체에서 찾습니다 (예: 기관명 + 파일 종류).</li>
                <li>• 행을 두 번 누르면 탐색기에서 열립니다. 개인폴더와 원가·급여 같은 민감한 이름은 목록에 없습니다.</li>
              </ul>
            </div>
          ) : result && !result.ok ? (
            <p role="alert" className="p-6 text-sm text-status-late">
              {result.error}
            </p>
          ) : (
            <table className="w-full min-w-[64rem] border-collapse text-left text-[13px]">
              <thead className="sticky top-0 z-10 bg-sunk text-xs text-ink-muted">
                <tr>
                  {["연도", "구분", "발주처·부서", "사업명", "이름", "종류", "수정일", "크기", "위치", ""].map((h, i) => (
                    <th key={i} scope="col" className="border-b border-line px-2.5 py-2 font-semibold whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className={loading ? "opacity-60" : undefined}>
                {rows.map((h) => (
                  <tr
                    key={h.path}
                    onClick={() => setSelected(h.path)}
                    onDoubleClick={() => openInExplorer(h)}
                    aria-selected={selected === h.path}
                    className={`group cursor-default border-b border-line last:border-0 ${selected === h.path ? "bg-brand-50 dark:bg-brand-900/30" : "hover:bg-sunk"} ${h.isDir ? "text-brand-700 dark:text-brand-300" : ""}`}
                  >
                    <td className="px-2.5 py-1.5 tabular-nums whitespace-nowrap">{h.year ?? ""}</td>
                    <td className="px-2.5 py-1.5 whitespace-nowrap">{h.category ?? ""}</td>
                    <td className="max-w-[12rem] truncate px-2.5 py-1.5" title={h.org ?? ""}>
                      {h.org ?? ""}
                    </td>
                    <td className="max-w-[16rem] truncate px-2.5 py-1.5" title={h.project ?? ""}>
                      {h.project ?? ""}
                    </td>
                    <td className="max-w-[18rem] truncate px-2.5 py-1.5 font-medium" title={h.name}>
                      {h.isDir && <span aria-hidden>📁 </span>}
                      {h.name}
                    </td>
                    <td className="px-2.5 py-1.5 whitespace-nowrap">{kindOf(h)}</td>
                    <td className="px-2.5 py-1.5 whitespace-nowrap tabular-nums">{formatDate(h.modified)}</td>
                    <td className="px-2.5 py-1.5 text-right whitespace-nowrap tabular-nums">{formatSize(h.size)}</td>
                    <td className="max-w-[16rem] truncate px-2.5 py-1.5 text-ink-soft" title={withDrive(parentOf(h.path))}>
                      {withDrive(parentOf(h.path))}
                    </td>
                    <td className="px-2 py-1 whitespace-nowrap">
                      <span className="flex gap-1 opacity-60 group-hover:opacity-100 group-aria-selected:opacity-100">
                        <button type="button" onClick={() => openInExplorer(h)} title={h.isDir ? "탐색기에서 폴더 열기" : "탐색기에서 파일 위치 열기"} className="rounded-md border border-line px-2 py-0.5 text-xs text-ink hover:border-brand-500">
                          열기
                        </button>
                        <button type="button" onClick={() => void copyPath(h)} title="전체 경로 복사" className="rounded-md border border-line px-2 py-0.5 text-xs text-ink hover:border-brand-500">
                          복사
                        </button>
                        <button type="button" onClick={() => openInTool(h.name, withDrive(parentOf(h.path)))} title="서버 자료 검색기에서 이 위치로 보기" className="rounded-md border border-line px-2 py-0.5 text-xs text-ink hover:border-brand-500">
                          검색기
                        </button>
                      </span>
                    </td>
                  </tr>
                ))}
                {!loading && result?.ok && !rows.length && (
                  <tr>
                    <td colSpan={10} className="px-4 py-8 text-center text-sm text-ink-muted">
                      찾은 항목이 없습니다. 단어를 줄이거나 「상위 경로 포함」을 켜 보세요.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
        </div>

        {/* 상태 · 도움말 */}
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
          <p role="status" aria-live="polite">
            {loading
              ? "찾는 중…"
              : result?.ok
                ? `검색 결과 ${result.total.toLocaleString()}개${result.capped ? " 이상" : ""}${result.total > rows.length ? ` · 위에서 ${rows.length}개 표시 (단어를 더 넣어 좁혀 보세요)` : ""}`
                : ""}
          </p>
          {note && <p className="text-brand-700 dark:text-brand-300">{note}</p>}
        </div>

        <details className="mt-2 text-xs text-ink-muted">
          <summary className="cursor-pointer hover:text-ink">폴더가 열리지 않나요?</summary>
          <ul className="mt-2 space-y-1.5 pl-1 leading-relaxed">
            <li>
              • <b className="text-ink">열기</b>는 영업관리보드의 「폴더 바로 열기 도우미」(board_folder_install.cmd)가 PC에 설치되어 있어야 합니다. 없으면 <b className="text-ink">복사</b>를 눌러 탐색기 주소창에 붙여 넣으세요.
            </li>
            <li>
              • <b className="text-ink">검색기</b>·「검색기에서 열기」는 PC에서 한 번 등록이 필요합니다:
              <span className="ml-1 inline-flex max-w-full items-center gap-1.5 align-middle">
                <code className="truncate rounded bg-sunk px-1.5 py-0.5 text-[11px]" title={SERVER_SEARCH_SETUP}>
                  vsfind_register.bat
                </code>
                <button type="button" onClick={() => void copySetup()} className="shrink-0 rounded border border-line px-1.5 py-0.5 text-[11px] hover:border-brand-500">
                  위치 복사
                </button>
              </span>
            </li>
            <li>• 회사 서버(RaiDrive) 드라이브가 연결되어 있어야 합니다. 목록은 주기적으로 새로 올립니다.</li>
          </ul>
        </details>
      </div>
    </dialog>
  );
}
