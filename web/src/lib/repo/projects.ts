// TEMP(D24): Spring Boot API 생기면 이 파일만 fetch(API_INTERNAL_URL)로 교체
// 사업(project) 저장소 — SQL 은 이 파일에만 둔다. 모든 쿼리는 매개변수 방식.
// 원가·수수료·단가·마진·급여 값은 읽지도 기록하지도 않는다.
import { Pool } from "pg";
import { isLocalDb, pool, type Db } from "../pg";
import { folderState, planSync, yearFromPath, type KnownProject, type SyncAction, type ZItem, type ZPayload } from "../sales/folderSync";
import { fromSchema, stagesOf, toSchema, type ArtifactType, type BoardStatus } from "../sales/rules";

export type Actor = { email: string; name: string };
export type FolderLink = "pending" | "linked" | "candidate";

export type ProjectListItem = {
  id: string;
  name: string;
  client: string;
  type: ArtifactType;
  status: BoardStatus;
  stage: number;
  tag: string;
  dueDate: string | null;
  folderLink: FolderLink;
  nasPath: string | null;
  docsDone: number;
  docsTotal: number;
  /** 우리 담당: 지정된 직원 이름, 없으면 폴더의 「00. 담당자_이름_직책」, 없으면 "" (미지정) */
  owner: string;
  /** 사업 연도 (폴더의 「2026년 통신공사」 등) */
  year: number;
  /** 발주처 부서(과), 폴더 번호 ("03") — 없으면 "" */
  dept: string;
  folderNo: string;
  /** 사업번호 (예: VM26-206-SG) — 없으면 "" */
  projectNo: string;
  updatedAt: string;
};

export type ProjectDetail = ProjectListItem & {
  contractNo: string | null;
  contractDate: string | null;
  clientContact: { person?: string; phone?: string } | null;
  candidatePath: string | null;
  docs: Record<string, true>;
  events: { at: string; kind: string; actor: string | null; text: string }[];
};

export type NewProject = {
  type: ArtifactType;
  lead: boolean;
  client: string;
  name: string;
  contractNo?: string;
  contractDate?: string;
  dueDate?: string;
  contractor?: string;
  clientContact?: { person?: string; phone?: string };
};

export type SyncResult = { skipped: boolean; linked: number; candidates: number; created: number; missing: number };

/* ---------- 내부 도우미 ---------- */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Row = Record<string, any>;

// DB 에 닿지 못할 때(컨테이너 꺼짐 등) pg 는 AggregateError 를 던지는데, Next 가 이를 화면으로
// 넘기지 못해 "불러오는 중…" 에서 멈춘다. 평범한 Error 로 바꿔 error.tsx 가 안내하게 한다.
const CONN_CODES = new Set(["ECONNREFUSED", "ENOTFOUND", "ETIMEDOUT", "ECONNRESET", "EAI_AGAIN"]);
export const DB_UNAVAILABLE = "DB_UNAVAILABLE";

export function asDbError(e: unknown): unknown {
  const code = (e as { code?: unknown })?.code;
  if (e instanceof AggregateError || (typeof code === "string" && CONN_CODES.has(code))) {
    // 원래 원인(코드·주소)은 서버 로그에만 남긴다 — 화면에는 DB_UNAVAILABLE 만 간다.
    const parts = e instanceof AggregateError ? e.errors : [e];
    const why = parts.map((x) => [(x as { code?: string })?.code, (x as { address?: string })?.address, (x as Error)?.message].filter(Boolean).join(" ")).join(" | ");
    console.error("[db] unavailable:", why || String(e));
    return new Error(DB_UNAVAILABLE, { cause: e });
  }
  return e;
}

export async function q(db: Db, sql: string, params: unknown[] = []): Promise<Row[]> {
  try {
    return (await db.query(sql, params)).rows as Row[];
  } catch (e) {
    throw asDbError(e);
  }
}

let spSeq = 0;

/** 트랜잭션. Pool 이면 BEGIN/COMMIT, 이미 열린 Client(테스트)면 SAVEPOINT. */
export async function withTx<T>(db: Db, fn: (tx: Db) => Promise<T>): Promise<T> {
  if (db instanceof Pool) {
    const c = await db.connect().catch((e: unknown) => {
      throw asDbError(e);
    });
    try {
      await c.query("BEGIN");
      const out = await fn(c);
      await c.query("COMMIT");
      return out;
    } catch (e) {
      await c.query("ROLLBACK").catch(() => undefined);
      throw e;
    } finally {
      c.release();
    }
  }
  const sp = `sp_${++spSeq}`;
  await db.query(`SAVEPOINT ${sp}`);
  try {
    const out = await fn(db);
    await db.query(`RELEASE SAVEPOINT ${sp}`);
    return out;
  } catch (e) {
    await db.query(`ROLLBACK TO SAVEPOINT ${sp}`).catch(() => undefined);
    throw e;
  }
}

/** 스키마 상태 → 보드 상태. lead 는 basic_info.lead. dropped 는 끝난 사업으로 본다. */
function boardStatus(status: string, info: Row): BoardStatus {
  if (status === "done" || status === "dropped") return "done";
  return info?.lead === true ? "lead" : "run";
}

function countTrue(docs: unknown): number {
  if (!docs || typeof docs !== "object") return 0;
  return Object.values(docs as Row).filter((v) => v === true).length;
}

function stableStringify(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stableStringify).join(",")}]`;
  if (v && typeof v === "object") {
    const o = v as Row;
    return `{${Object.keys(o)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stableStringify(o[k])}`)
      .join(",")}}`;
  }
  return JSON.stringify(v) ?? "null";
}

/** 한국 시간 기준 연도 (서버가 UTC 여도 연말·연초에 어긋나지 않게) */
const seoulYear = (d: Date = new Date()): number =>
  Number(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric" }).format(d));

/** 동기화 직렬화용 advisory lock 키 (임의 상수) */
const SYNC_LOCK_KEY = "7420220001";

const iso = (v: unknown): string => (v instanceof Date ? v.toISOString() : String(v));

const LIST_SELECT = `
  SELECT p.id, p.project_no, p.name, p.year, p.biz_type, p.case_code, p.status, p.stage, p.basic_info,
         to_char(p.due_date, 'YYYY-MM-DD') AS due_date, to_char(p.contract_date, 'YYYY-MM-DD') AS contract_date,
         p.folder_link, p.nas_path, p.candidate_path, p.contract_no, p.client_contact, p.updated_at,
         COALESCE(o.name, '') AS client,
         TRIM(COALESCE(ou.name, '') || ' ' || COALESCE(ou.position, '')) AS owner_user
    FROM project p
    LEFT JOIN organization o ON o.id = p.client_org_id
    LEFT JOIN app_user ou ON ou.id = p.owner_user_id`;

/** 행 → 목록 항목. biz_type 을 못 읽으면 null (id 만 경고). */
function toListItem(r: Row): ProjectListItem | null {
  let type: ArtifactType;
  try {
    type = fromSchema(r.biz_type, r.case_code ?? null);
  } catch {
    console.warn(`projects: unmappable biz_type, skipped id=${r.id}`);
    return null;
  }
  const info: Row = r.basic_info ?? {};
  const status = boardStatus(r.status, info);
  const docsTotal = stagesOf(type, status).reduce((n, s) => n + s.d.length, 0);
  return {
    id: r.id,
    name: r.name,
    client: r.client,
    type,
    status,
    stage: r.stage,
    tag: typeof info.tag === "string" ? info.tag : "",
    dueDate: r.due_date ?? null,
    folderLink: r.folder_link,
    nasPath: r.nas_path ?? null,
    docsDone: countTrue(info.docs),
    docsTotal,
    owner: r.owner_user || (typeof info.owner === "string" ? info.owner : ""),
    year: Number(r.year),
    dept: typeof info.dept === "string" ? info.dept : "",
    folderNo: typeof info.folder_no === "string" ? info.folder_no : "",
    projectNo: r.project_no ?? "",
    updatedAt: iso(r.updated_at),
  };
}

const EVENT_LABEL: Record<string, string> = {
  folder_linked: "폴더 연결됨",
  folder_changed: "폴더 변경",
  folder_candidate: "폴더 후보 발견",
  folder_missing: "폴더를 찾을 수 없음",
  created_from_folder: "폴더에서 사업 생성",
  created: "사업 등록",
};

function eventText(kind: string, payload: Row | null): string {
  if (kind === "comment") return String(payload?.text ?? "");
  const label = EVENT_LABEL[kind] ?? kind;
  const ch = Array.isArray(payload?.changes) ? (payload?.changes as string[]) : [];
  return ch.length ? `${label}: ${ch.join(", ")}` : label;
}

/** A development test account (…@vos.test) tried to write to a shared (non-local) database. */
export class TestAccountWriteError extends Error {
  constructor() {
    super("TEST_ACCOUNT_READONLY");
  }
}

export async function ensureAppUser(actor: Actor, db: Db = pool): Promise<string> {
  const email = actor.email.trim().toLowerCase();
  // Test accounts are not in the directory. They may only write to a local Docker DB, so test rows never
  // reach the shared (Supabase / 사내) database. Actions check this first and show a message (lib/testWrites.ts).
  if (email.endsWith("@vos.test") && !isLocalDb()) throw new TestAccountWriteError();
  const rows = await q(
    db,
    // Staff already exist (lib/repo/users.ts); this only adds a row for development test accounts
    // (…@vos.test) on a local DB, marked is_system so they never show in the org chart or sign in from the DB.
    `INSERT INTO app_user (email, name, is_system) VALUES ($1::text, $2, $1::text LIKE '%@vos.test')
     ON CONFLICT (email) DO UPDATE SET email = EXCLUDED.email
     RETURNING id`,
    [email, actor.name],
  );
  return rows[0].id as string;
}

async function findOrCreateOrg(name: string, db: Db): Promise<string> {
  const found = await q(db, "SELECT id FROM organization WHERE name = $1 AND sub_unit IS NULL ORDER BY created_at LIMIT 1", [name]);
  if (found.length) return found[0].id as string;
  const made = await q(db, "INSERT INTO organization (name, org_type) VALUES ($1, 'government') RETURNING id", [name]);
  return made[0].id as string;
}

export async function audit(
  userId: string | null,
  action: string,
  table: string,
  id: string | null,
  detail: Row,
  db: Db,
): Promise<void> {
  await q(db, "INSERT INTO audit_log (user_id, action, target_table, target_id, detail) VALUES ($1, $2, $3, $4, $5)", [
    userId,
    action,
    table,
    id,
    JSON.stringify(detail),
  ]);
}

async function addEvent(projectId: string, kind: string, actorId: string | null, payload: Row, db: Db): Promise<void> {
  await q(db, "INSERT INTO project_event (project_id, actor_user_id, kind, payload) VALUES ($1, $2, $3, $4)", [
    projectId,
    actorId,
    kind,
    JSON.stringify(payload),
  ]);
}

/* ---------- 읽기 ---------- */

export async function listProjects(db: Db = pool): Promise<ProjectListItem[]> {
  const rows = await q(db, `${LIST_SELECT} WHERE p.deleted_at IS NULL ORDER BY p.updated_at DESC, p.id`);
  return rows.map(toListItem).filter((x): x is ProjectListItem => x !== null);
}

/** 마지막 Z: 폴더 동기화 시각 (ISO), 한 번도 없으면 null. */
export async function lastFolderSync(db: Db = pool): Promise<string | null> {
  const rows = await q(db, "SELECT last_at FROM sync_state WHERE source = 'z'");
  return rows.length ? iso(rows[0].last_at) : null;
}

export async function getProject(id: string, db: Db = pool): Promise<ProjectDetail | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const rows = await q(db, `${LIST_SELECT} WHERE p.id = $1 AND p.deleted_at IS NULL`, [id]);
  if (!rows.length) return null;
  const base = toListItem(rows[0]);
  if (!base) return null;
  const r = rows[0];
  const info: Row = r.basic_info ?? {};
  const ev = await q(
    db,
    `SELECT e.at, e.kind, e.payload, u.name AS actor
       FROM project_event e LEFT JOIN app_user u ON u.id = e.actor_user_id
      WHERE e.project_id = $1 ORDER BY e.id DESC LIMIT 200`,
    [id],
  );
  return {
    ...base,
    contractNo: r.contract_no ?? null,
    contractDate: r.contract_date ?? null,
    clientContact: r.client_contact ?? null,
    candidatePath: r.candidate_path ?? null,
    docs: (info.docs ?? {}) as Record<string, true>,
    events: ev.map((e) => ({ at: iso(e.at), kind: e.kind, actor: e.actor ?? null, text: eventText(e.kind, e.payload) })),
  };
}

/* ---------- 쓰기 (화면) ---------- */

class DuplicateContractNo extends Error {}

export async function createProject(
  input: NewProject,
  actor: Actor,
  db: Db = pool,
): Promise<{ ok: true; id: string } | { ok: false; error: "duplicate_contract_no" }> {
  const contractNo = input.contractNo?.trim() || null;
  try {
    return await withTx(db, async (tx) => {
      if (contractNo) {
        const dup = await q(tx, "SELECT 1 FROM project WHERE contract_no = $1 AND deleted_at IS NULL", [contractNo]);
        if (dup.length) throw new DuplicateContractNo();
      }
      const userId = await ensureAppUser(actor, tx);
      const clientId = input.client.trim() ? await findOrCreateOrg(input.client.trim(), tx) : null;
      const company = await q(tx, "SELECT id FROM company WHERE code = 'VISION'");
      const { biz_type, case_code } = toSchema(input.type);
      const year = input.contractDate ? Number(input.contractDate.slice(0, 4)) : seoulYear();
      const info: Row = {};
      if (input.lead) info.lead = true;
      if (input.contractor) info.contractor = input.contractor;
      const rows = await q(
        tx,
        `INSERT INTO project (company_id, name, year, biz_type, case_code, client_org_id, owner_user_id, stage, status,
                              contract_no, contract_date, due_date, client_contact, basic_info, source, folder_link)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 0, 'open', $8, $9, $10, $11, $12, 'web', 'pending')
         RETURNING id`,
        [
          company[0]?.id ?? null,
          input.name.trim(),
          year,
          biz_type,
          case_code,
          clientId,
          userId,
          contractNo,
          input.contractDate || null,
          input.dueDate || null,
          input.clientContact ? JSON.stringify(input.clientContact) : null,
          JSON.stringify(info),
        ],
      );
      const id = rows[0].id as string;
      await addEvent(id, "created", userId, {}, tx);
      await audit(userId, "create", "project", id, { source: "web", type: input.type, lead: input.lead }, tx);
      return { ok: true as const, id };
    });
  } catch (e) {
    const pe = e as { code?: string; constraint?: string };
    if (e instanceof DuplicateContractNo || (pe.code === "23505" && pe.constraint === "project_contract_no_uq")) {
      return { ok: false, error: "duplicate_contract_no" };
    }
    throw e;
  }
}

export async function addComment(projectId: string, text: string, actor: Actor, db: Db = pool): Promise<void> {
  await withTx(db, async (tx) => {
    const userId = await ensureAppUser(actor, tx);
    await addEvent(projectId, "comment", userId, { text }, tx);
    await audit(userId, "create", "project_event", projectId, { kind: "comment" }, tx);
  });
}

export async function linkCandidate(projectId: string, actor: Actor, db: Db = pool): Promise<void> {
  await withTx(db, async (tx) => {
    const rows = await q(tx, "SELECT candidate_path FROM project WHERE id = $1 AND deleted_at IS NULL FOR UPDATE", [projectId]);
    const path = rows[0]?.candidate_path as string | null | undefined;
    if (!path) throw new Error("no candidate to link");
    const userId = await ensureAppUser(actor, tx);
    await q(
      tx,
      `UPDATE project SET nas_path = candidate_path, candidate_path = NULL, folder_link = 'linked',
                          folder_seen_at = now(), updated_at = now()
        WHERE id = $1`,
      [projectId],
    );
    await addEvent(projectId, "folder_linked", userId, { by: "manual", changes: [] }, tx);
    await audit(userId, "update", "project", projectId, { link: "candidate" }, tx);
  });
}

/* ---------- Z: 폴더 동기화 ---------- */

const FOLDER_EVENTS = ["folder_linked", "folder_changed", "folder_candidate", "folder_missing", "created_from_folder"];

async function loadKnown(db: Db): Promise<KnownProject[]> {
  const rows = await q(db, `${LIST_SELECT} WHERE p.deleted_at IS NULL`);
  const out: KnownProject[] = [];
  for (const r of rows) {
    const item = toListItem(r);
    if (!item) continue;
    out.push({
      id: r.id,
      nasPath: r.nas_path ?? null,
      candidatePath: r.candidate_path ?? null,
      folderLink: r.folder_link,
      contractNo: r.contract_no ?? null,
      client: r.client,
      name: r.name,
      type: item.type,
      status: item.status,
    });
  }
  return out;
}

async function lastFolderEvent(projectId: string, db: Db): Promise<string | null> {
  const r = await q(db, "SELECT kind FROM project_event WHERE project_id = $1 AND kind = ANY($2) ORDER BY id DESC LIMIT 1", [
    projectId,
    FOLDER_EVENTS,
  ]);
  return r.length ? (r[0].kind as string) : null;
}

/** 폴더가 말해 주는 상태를 스키마 값으로 */
function schemaState(item: ZItem, existing: Row | null, existingInfo: Row) {
  const st = folderState(item);
  const info: Row = { ...existingInfo, docs: st.docs, tag: st.tag, folder_no: item.num, ...(st.owner ? { owner: st.owner } : {}) };
  if (item.dept !== undefined) info.dept = item.dept;
  if (st.status === "lead") info.lead = true;
  else delete info.lead;
  const keep = existing?.status === "delayed" || existing?.status === "dropped" ? (existing.status as string) : "open";
  const status = st.status === "done" ? "done" : keep;
  return { status, stage: st.status === "lead" ? 0 : st.stage, info };
}

/** 같은 폴더(nas_path)를 쥐고 있는 다른 사업의 연결을 풀어 둔다 (유일 색인 충돌로 동기화 전체가 실패하는 것을 막음). */
async function releasePath(path: string, keepId: string | null, db: Db): Promise<void> {
  const rows = await q(
    db,
    `UPDATE project SET nas_path = NULL, folder_link = 'pending', updated_at = now()
      WHERE nas_path = $1 AND ($2::uuid IS NULL OR id <> $2::uuid) AND deleted_at IS NULL
      RETURNING id`,
    [path, keepId],
  );
  for (const r of rows) {
    await addEvent(r.id as string, "folder_changed", null, { by: "sync", changes: ["폴더가 다른 사업에 연결되어 연결을 해제함"] }, db);
  }
}

async function applyLink(a: Extract<SyncAction, { kind: "link" }>, db: Db): Promise<void> {
  const cur = (await q(db, "SELECT folder_link, nas_path, stage, status, basic_info FROM project WHERE id = $1 FOR UPDATE", [a.projectId]))[0];
  if (!cur) return;
  await releasePath(a.item.path, a.projectId, db);
  const wasLinked = cur.folder_link === "linked";
  const lastEv = wasLinked ? await lastFolderEvent(a.projectId, db) : null;
  const next = schemaState(a.item, cur, cur.basic_info ?? {});
  const unchanged =
    wasLinked &&
    cur.nas_path === a.item.path &&
    cur.status === next.status &&
    cur.stage === next.stage &&
    stableStringify(cur.basic_info ?? {}) === stableStringify(next.info);
  if (unchanged) {
    await q(db, "UPDATE project SET folder_seen_at = now() WHERE id = $1", [a.projectId]);
  } else {
    await q(
      db,
      `UPDATE project SET nas_path = $2, folder_link = 'linked', folder_seen_at = now(), candidate_path = NULL,
                          stage = $3, status = $4, basic_info = $5, updated_at = now()
        WHERE id = $1`,
      [a.projectId, a.item.path, next.stage, next.status, JSON.stringify(next.info)],
    );
  }
  if (!wasLinked) {
    await addEvent(a.projectId, "folder_linked", null, { by: a.by, changes: a.changes }, db);
  } else if (a.changes.length) {
    await addEvent(a.projectId, "folder_changed", null, { by: a.by, changes: a.changes }, db);
  } else if (lastEv === "folder_missing") {
    // 사라졌다가 다시 보인 경우를 남겨 두어야 다음에 또 사라졌을 때 알림이 다시 기록된다.
    await addEvent(a.projectId, "folder_changed", null, { by: a.by, changes: ["폴더 다시 확인됨"] }, db);
  }
}

async function applyCandidate(a: Extract<SyncAction, { kind: "candidate" }>, db: Db): Promise<void> {
  const cur = (await q(db, "SELECT candidate_path FROM project WHERE id = $1 FOR UPDATE", [a.projectId]))[0];
  if (!cur) return;
  await q(db, "UPDATE project SET folder_link = 'candidate', candidate_path = $2 WHERE id = $1", [a.projectId, a.item.path]);
  if (cur.candidate_path !== a.item.path) {
    await addEvent(a.projectId, "folder_candidate", null, { path: a.item.path }, db);
  }
}

async function applyCreate(a: Extract<SyncAction, { kind: "create" }>, year: number, db: Db): Promise<void> {
  const next = schemaState(a.item, null, {});
  const st = folderState(a.item);
  const clientId = a.item.client.trim() ? await findOrCreateOrg(a.item.client.trim(), db) : null;
  const company = await q(db, "SELECT id FROM company WHERE code = 'VISION'");
  const { biz_type, case_code } = toSchema(a.item.type);
  await releasePath(a.item.path, null, db);
  const rows = await q(
    db,
    `INSERT INTO project (company_id, name, year, biz_type, case_code, client_org_id, stage, status, basic_info,
                          nas_path, folder_link, folder_seen_at, source)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'linked', now(), 'folder')
     RETURNING id`,
    [company[0]?.id ?? null, st.name, yearFromPath(a.item.path) ?? year, biz_type, case_code, clientId, next.stage, next.status, JSON.stringify(next.info), a.item.path],
  );
  await addEvent(rows[0].id as string, "created_from_folder", null, { path: a.item.path }, db);
}

async function applyMissing(a: Extract<SyncAction, { kind: "missing" }>, db: Db): Promise<void> {
  if ((await lastFolderEvent(a.projectId, db)) === "folder_missing") return;
  await addEvent(a.projectId, "folder_missing", null, {}, db);
}

export async function applyFolderSync(payload: ZPayload, db: Db = pool): Promise<SyncResult> {
  return withTx(db, async (tx) => {
    // 겹치는 요청을 한 줄로 세운다 (트랜잭션이 끝나면 자동으로 풀림). 읽기·계획·쓰기 모두 잠금 안에서 한다.
    await q(tx, "SELECT pg_advisory_xact_lock($1)", [SYNC_LOCK_KEY]);
    const last = await q(tx, "SELECT last_at FROM sync_state WHERE source = 'z'");
    const lastAt = last.length ? iso(last[0].last_at) : null;
    const known = await loadKnown(tx);
    const plan = planSync(known, payload, lastAt); // 빈 payload·잘못된 at 은 여기서 던짐 (쓴 것 없음)
    if (plan.skip) return { skipped: true, linked: 0, candidates: 0, created: 0, missing: 0 };

    const result: SyncResult = { skipped: false, linked: 0, candidates: 0, created: 0, missing: 0 };
    const year = seoulYear(new Date(payload.at));
    for (const a of plan.actions) {
      if (a.kind === "link") {
        await applyLink(a, tx);
        result.linked++;
      } else if (a.kind === "candidate") {
        await applyCandidate(a, tx);
        result.candidates++;
      } else if (a.kind === "create") {
        await applyCreate(a, year, tx);
        result.created++;
      } else {
        await applyMissing(a, tx);
        result.missing++;
      }
    }
    await q(
      tx,
      `INSERT INTO sync_state (source, last_at) VALUES ('z', $1)
       ON CONFLICT (source) DO UPDATE SET last_at = EXCLUDED.last_at
         WHERE sync_state.last_at < EXCLUDED.last_at`,
      [payload.at],
    );
    await audit(null, "sync", "project", null, { linked: result.linked, candidates: result.candidates, created: result.created, missing: result.missing }, tx);
    return result;
  });
}
