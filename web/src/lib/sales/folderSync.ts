// Z: 사업 폴더 동기화 계획 (순수 함수). 참고본: docs/reference/sales-board-artifact/index.html 1090~1138
import { stagesOf, type ArtifactType, type BoardStatus } from "./rules";

export type ZItem = {
  path: string;
  name: string;
  num: string;
  type: ArtifactType;
  client: string;
  dept?: string;
  suffix?: string;
  subs?: string[];
  vosProjectId?: string;
};

export type ZPayload = { ok: boolean; at: string; count?: number; items: ZItem[] };

export type KnownProject = {
  id: string;
  nasPath: string | null;
  folderLink: "pending" | "linked" | "candidate";
  contractNo: string | null;
  client: string;
  name: string;
  type: ArtifactType;
  status: BoardStatus;
};

export type SyncAction =
  | { kind: "link"; projectId: string; item: ZItem; by: "marker" | "path" | "moved"; changes: string[] }
  | { kind: "candidate"; projectId: string; item: ZItem }
  | { kind: "create"; item: ZItem }
  | { kind: "missing"; projectId: string };

/* ---------- 경로·이름 도우미 (artifact z* 이식) ---------- */

/** 비교용 경로: \ → /, 끝 / 제거, NFC, 소문자 */
export const zN = (s: string | null | undefined): string =>
  String(s ?? "")
    .normalize("NFC")
    .replace(/[\\/]+/g, "/")
    .replace(/\/$/, "")
    .toLowerCase();

/** 비교용 상위 경로 */
export const zPar = (s: string | null | undefined): string => {
  const n = zN(s);
  return n.slice(0, n.lastIndexOf("/"));
};

/** 원문 경로의 마지막 폴더 이름 */
export const zLast = (s: string | null | undefined): string => {
  const t = String(s ?? "").replace(/[\\/]+$/, "");
  return t.slice(Math.max(t.lastIndexOf("\\"), t.lastIndexOf("/")) + 1);
};

/** 폴더 이름 앞의 번호 ("03. 사업" → "03") */
export const zNum = (n: string | null | undefined): string => (String(n ?? "").match(/^(\d+)\.\s*/) ?? [])[1] ?? "";

const ZSUF = /_(정산완료|입금완료|계약취소|완료|인수인계)(\([^)]*\))?$/;

/** 번호와 상태 꼬리표를 뺀 이름 */
export const zBase = (n: string | null | undefined): string =>
  String(n ?? "")
    .replace(/^\d+\.\s*/, "")
    .replace(ZSUF, "")
    .trim();

/** 상태 꼬리표 ("x_정산완료(261103)" → "정산완료(261103)") */
export const zSuf = (n: string | null | undefined): string => {
  const m = String(n ?? "").match(ZSUF);
  return m ? m[0].slice(1) : "";
};

/** 이름 비교 키 (공백 제거) */
export const zKey = (n: string | null | undefined): string => zBase(n).replace(/\s/g, "");

/** 서류 [이름, 폴더 힌트]에서 폴더 이름과 맞춰볼 낱말들 */
const zKws = (d: [string, string]): string[] =>
  (d[0] + "·" + d[1])
    .split(/[·/]/)
    .map((h) =>
      h
        .replace(/^[③④]\s*/, "")
        .replace(/^\d+\.\s*/, "")
        .replace(/\(.*?\)/g, "")
        .replace(/\s/g, ""),
    )
    .filter((h) => h.length >= 2 && !/확인필요|경영지원팀|폴더명|^02-sales/.test(h));

export type FolderState = {
  status: BoardStatus;
  stage: number;
  docs: Record<string, true>;
  tag: string;
  name: string;
};

/** 폴더 하나가 말해 주는 사업 상태 (zNew + zDocs) */
export function folderState(item: ZItem): FolderState {
  const done = !!item.suffix;
  const lead = !done && Number(item.num) >= 1000;
  const status: BoardStatus = done ? "done" : lead ? "lead" : "run";
  const name = item.num
    ? zBase(item.name) || item.name
    : item.name.replace(/^[^_]*_/, "").replace(/\(완료\)$/, "").trim() || item.name;

  const S = stagesOf(item.type, status);
  const ss = (item.subs ?? []).map((s) => s.replace(/^\d+\.\s*/, "").replace(/\s/g, ""));
  const docs: Record<string, true> = {};
  let stage = 0;
  S.forEach((s, i) =>
    s.d.forEach((d, j) => {
      if (zKws(d).some((k) => ss.some((x) => x.includes(k)))) {
        docs[`${i}-${j}`] = true;
        if (status === "run") stage = Math.max(stage, i);
      }
    }),
  );
  if (status === "done") {
    S.forEach((s, i) => s.d.forEach((_, j) => (docs[`${i}-${j}`] = true)));
    stage = S.length - 1;
  }
  return { status, stage, docs, tag: done ? (item.suffix as string) : "", name };
}

/** 기존 폴더 경로(이전 상태)와 새 폴더를 비교한 변경 목록 (zUpd) */
function diffChanges(nasPath: string | null, it: ZItem): string[] {
  if (!nasPath) return [];
  const n0 = zLast(nasPath);
  const ch: string[] = [];
  if (zPar(nasPath) !== zPar(it.path)) ch.push("위치 이동");
  if (zKey(it.name) !== zKey(n0)) ch.push("이름 변경");
  const s0 = zSuf(n0) || (/\(완료\)$/.test(n0) ? "완료" : "");
  const s1 = it.suffix ?? "";
  if (s1 !== s0) ch.push("상태 " + (s1 || "진행"));
  if (zNum(n0) !== (it.num || "")) ch.push("번호 " + (zNum(n0) || "-") + " → " + (it.num || "-"));
  return ch;
}

/** 이번 Z: 폴더 목록을 알려진 사업에 어떻게 반영할지 계획 */
export function planSync(
  projects: KnownProject[],
  payload: ZPayload,
  lastAt: string | null,
): { skip: true } | { skip: false; actions: SyncAction[] } {
  if (!payload || !payload.ok || !Array.isArray(payload.items) || payload.items.length === 0) {
    throw new Error("empty payload");
  }
  if (lastAt !== null && new Date(payload.at).getTime() <= new Date(lastAt).getTime()) {
    return { skip: true };
  }

  // 999로 시작하는 번호 폴더는 제외 폴더
  const items = payload.items.filter((i) => !String(i.num ?? "").startsWith("999"));
  const used = new Set<ZItem>();
  const matched = new Set<string>(); // 이미 이번 실행에서 처리된 사업 id
  const actions: SyncAction[] = [];
  const linkedIds = new Set<string>();

  const link = (p: KnownProject, item: ZItem, by: "marker" | "path" | "moved") => {
    used.add(item);
    matched.add(p.id);
    linkedIds.add(p.id);
    actions.push({ kind: "link", projectId: p.id, item, by, changes: diffChanges(p.nasPath, item) });
  };

  // 1. 표식(vosProjectId)
  for (const p of projects) {
    const it = items.find((i) => !used.has(i) && i.vosProjectId === p.id);
    if (it) link(p, it, "marker");
  }

  // 2. 같은 경로
  for (const p of projects) {
    if (matched.has(p.id) || !p.nasPath) continue;
    const k = zN(p.nasPath);
    const it = items.find((i) => !used.has(i) && zN(i.path) === k);
    if (it) link(p, it, "path");
  }

  // 3. 같은 상위 폴더 + 같은 번호 (딱 하나일 때만)
  for (const p of projects) {
    if (matched.has(p.id) || !p.nasPath) continue;
    const num = zNum(zLast(p.nasPath));
    if (!num) continue;
    const par = zPar(p.nasPath);
    const c = items.filter((i) => !used.has(i) && i.num === num && zPar(i.path) === par);
    if (c.length === 1) link(p, c[0], "moved");
  }

  // 4. 대기(pending) 사업의 후보: 계약번호 포함 또는 거래처+이름 일치 (자동 연결 안 함)
  for (const p of projects) {
    if (matched.has(p.id) || p.folderLink !== "pending") continue;
    const pk = zKey(p.client + p.name);
    const it = items.find(
      (i) =>
        !used.has(i) &&
        ((p.contractNo ? i.name.includes(p.contractNo) : false) || zKey(i.client + zBase(i.name)) === pk),
    );
    if (it) {
      used.add(it);
      matched.add(p.id);
      actions.push({ kind: "candidate", projectId: p.id, item: it });
    }
  }

  // 5. 나머지는 새 사업
  for (const i of items) if (!used.has(i)) actions.push({ kind: "create", item: i });

  // 연결된 사업인데 폴더가 없으면 missing
  for (const p of projects) {
    if (p.folderLink === "linked" && !linkedIds.has(p.id)) actions.push({ kind: "missing", projectId: p.id });
  }

  return { skip: false, actions };
}
