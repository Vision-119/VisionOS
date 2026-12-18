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
  /** 후보(candidate)로 제안했던 폴더 경로 */
  candidatePath: string | null;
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
  const t = String(s ?? "").normalize("NFC").replace(/[\\/]+$/, "");
  return t.slice(Math.max(t.lastIndexOf("\\"), t.lastIndexOf("/")) + 1);
};

/** 폴더 이름 앞의 번호 ("03. 사업" → "03") */
export const zNum = (n: string | null | undefined): string => (String(n ?? "").normalize("NFC").match(/^(\d+)\.\s*/) ?? [])[1] ?? "";

const ZSUF = /_(정산완료|입금완료|계약취소|완료|인수인계)(\([^)]*\))?$/;

/** 번호와 상태 꼬리표를 뺀 이름 */
export const zBase = (n: string | null | undefined): string =>
  String(n ?? "")
    .normalize("NFC")
    .replace(/^\d+\.\s*/, "")
    .replace(ZSUF, "")
    .trim();

/** 상태 꼬리표 ("x_정산완료(261103)" → "정산완료(261103)") */
export const zSuf = (n: string | null | undefined): string => {
  const m = String(n ?? "").normalize("NFC").match(ZSUF);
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
  /** 우리 담당 ("이름 직책"), 폴더에 없으면 "" */
  owner: string;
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
  return { status, stage, docs, tag: done ? (item.suffix as string) : "", name, owner: ownerFromSubs(item.subs) };
}

/** 사업 연도: 경로의 「2026년 통신공사」 같은 폴더에서. 없으면 null (그때는 동기화 시각의 연도). */
export function yearFromPath(path: string): number | null {
  const m = String(path ?? "").normalize("NFC").match(/[\\/](\d{4})년[^\\/]*[\\/]/);
  const y = m ? Number(m[1]) : NaN;
  return y >= 2000 && y <= 2100 ? y : null;
}

/** 우리 담당: 사업 폴더 안 「00. 담당자_이름_직책」 하위 폴더 (02-sales-project 스킬이 만듦) → "이름 직책". 없으면 "". */
export function ownerFromSubs(subs: string[] | undefined): string {
  for (const s of subs ?? []) {
    const m = s.normalize("NFC").match(/^\d+\.\s*담당자_([^_]+)(?:_(.+))?$/);
    if (m) return [m[1].trim(), m[2]?.trim()].filter(Boolean).join(" ");
  }
  return "";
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

const nfc = (s: string | null | undefined): string => String(s ?? "").normalize("NFC");

/** 이번 Z: 폴더 목록을 알려진 사업에 어떻게 반영할지 계획 */
export function planSync(
  rawProjects: KnownProject[],
  rawPayload: ZPayload,
  lastAt: string | null,
): { skip: true } | { skip: false; actions: SyncAction[] } {
  if (!rawPayload || !rawPayload.ok || !Array.isArray(rawPayload.items) || rawPayload.items.length === 0) {
    throw new Error("empty payload");
  }
  const atMs = Date.parse(rawPayload.at);
  if (Number.isNaN(atMs)) throw new Error("invalid at");
  if (lastAt !== null && atMs <= Date.parse(lastAt)) {
    return { skip: true };
  }

  // 이름·경로는 한 번만 NFC로 맞춰 둠 (macOS/NAS에서 NFD로 올 수 있음)
  const projects: KnownProject[] = rawProjects.map((p) => ({
    ...p,
    nasPath: p.nasPath === null ? null : nfc(p.nasPath),
    candidatePath: p.candidatePath == null ? null : nfc(p.candidatePath),
    client: nfc(p.client),
    name: nfc(p.name),
    contractNo: p.contractNo === null ? null : nfc(p.contractNo),
  }));
  const normItem = (i: ZItem): ZItem => ({
    ...i,
    path: nfc(i.path),
    name: nfc(i.name),
    num: nfc(i.num),
    client: nfc(i.client),
    ...(i.dept !== undefined ? { dept: nfc(i.dept) } : {}),
    ...(i.suffix !== undefined ? { suffix: nfc(i.suffix) } : {}),
    ...(i.subs !== undefined ? { subs: i.subs.map(nfc) } : {}),
  });

  // 999로 시작하는 번호 폴더는 제외 폴더
  const items = rawPayload.items.map(normItem).filter((i) => !i.num.startsWith("999"));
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
    const cands = items.filter((i) => !used.has(i) && i.vosProjectId === p.id);
    // 폴더를 복사하면 표식도 따라간다 → 원래 경로의 것을 먼저 고른다.
    const it = (p.nasPath && cands.find((i) => zN(i.path) === zN(p.nasPath as string))) || cands[0];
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
    // 주의: 이름이 바뀐 폴더의 번호를 같은 상위 폴더의 새 폴더가 쓰면 그쪽에 연결될 수 있음 (artifact와 동일)
    if (c.length === 1) link(p, c[0], "moved");
  }

  // 4a. 이미 후보로 제안한 폴더가 그대로 있으면 같은 후보를 다시 냄 (새 사업 중복 생성 방지)
  for (const p of projects) {
    if (matched.has(p.id) || p.folderLink !== "candidate" || !p.candidatePath) continue;
    const k = zN(p.candidatePath);
    const it = items.find((i) => !used.has(i) && zN(i.path) === k);
    if (it) {
      used.add(it);
      matched.add(p.id);
      actions.push({ kind: "candidate", projectId: p.id, item: it });
    }
  }

  // 4. 연결 안 된(pending·candidate) 사업의 후보: 계약번호 포함 또는 거래처+이름 일치 (자동 연결 안 함)
  for (const p of projects) {
    if (matched.has(p.id) || p.folderLink === "linked") continue;
    const pk = zKey(p.client + p.name);
    const cn = (p.contractNo ?? "").trim();
    const it = items.find((i) => {
      if (used.has(i)) return false;
      if (cn.length >= 6 && i.name.includes(cn)) return true;
      return pk !== "" && zKey(i.client + zBase(i.name)) === pk;
    });
    if (it) {
      used.add(it);
      matched.add(p.id);
      actions.push({ kind: "candidate", projectId: p.id, item: it });
    }
  }

  // 3b. 다른 상위 폴더로 옮겨진 경우: 이름(번호·꼬리표 뺀 것)이 같고 양쪽 모두 하나뿐일 때
  const baseKey = (path: string) => zKey(zLast(path));
  for (const p of projects) {
    if (matched.has(p.id) || !p.nasPath) continue;
    const k = baseKey(p.nasPath);
    if (!k) continue;
    const sameProj = projects.filter((q) => !matched.has(q.id) && q.nasPath && baseKey(q.nasPath) === k);
    const c = items.filter((i) => !used.has(i) && baseKey(i.path) === k);
    // 같은 이름의 대기·후보 사업이 있으면 그쪽 후보 제안이 우선 (다른 거래처 폴더를 가져가지 않음)
    const openSame = projects.some((q) => q.folderLink !== "linked" && zKey(q.name) === k);
    if (sameProj.length === 1 && c.length === 1 && !openSame) link(p, c[0], "moved");
  }

  // 5. 나머지는 새 사업
  for (const i of items) if (!used.has(i)) actions.push({ kind: "create", item: i });

  // 연결된 사업인데 폴더가 없으면 missing
  for (const p of projects) {
    if (p.folderLink === "linked" && !linkedIds.has(p.id)) actions.push({ kind: "missing", projectId: p.id });
  }

  return { skip: false, actions };
}
