// TEMP(D24): Spring Boot API 생기면 이 파일만 fetch(API_INTERNAL_URL)로 교체
// 영업기획팀 영업보고(방문 기록·계획) 저장소 — SQL 은 이 파일에만 둔다. 모든 쿼리는 매개변수 방식.
// 담당자 이름·연락처·메일은 개인정보: 감사 기록(audit_log)에는 남기지 않는다.
import { pool, type Db } from "../pg";
import { isPending, orgKey, type Target, type TargetStage, type Visit, type VisitInput, type VisitStatus } from "../sales/visits";
import { audit, ensureAppUser, q, withTx, type Actor, type Row } from "./projects";

const COLS = `v.id, v.region, v.org, v.dept, to_char(v.visit_date, 'YYYY-MM-DD') AS visit_date, v.status, v.react,
  v.contact_pos, v.contact_name, v.contact_tel, v.contact_email, v.memo, v.next_action, v.note, v.source,
  cu.name AS created_by_name, cu.email AS created_by_email, uu.name AS updated_by_name, v.updated_at`;

const FROM = `FROM sales_visit v
  LEFT JOIN app_user cu ON cu.id = v.created_by
  LEFT JOIN app_user uu ON uu.id = v.updated_by`;

const toVisit = (r: Row): Visit => ({
  id: r.id,
  region: r.region ?? "",
  org: r.org,
  dept: r.dept ?? "",
  date: r.visit_date ?? null,
  status: r.status,
  react: r.react ?? null,
  pos: r.contact_pos ?? "",
  name: r.contact_name ?? "",
  tel: r.contact_tel ?? "",
  email: r.contact_email ?? "",
  memo: r.memo ?? "",
  next: r.next_action ?? "",
  note: r.note ?? "",
  source: r.source,
  createdBy: r.created_by_name ?? null,
  createdByEmail: r.created_by_email ?? null,
  updatedBy: r.updated_by_name ?? null,
  updatedAt: new Date(r.updated_at).toISOString(),
});

const nul = (s: string) => (s ? s : null);
const values = (v: VisitInput) => [
  nul(v.region), v.org, nul(v.dept), v.date, v.status, v.react,
  nul(v.pos), nul(v.name), nul(v.tel), nul(v.email), nul(v.memo), nul(v.next), nul(v.note),
];

/** 지워지지 않은 모든 방문 (최근 것부터). */
export async function listVisits(db: Db = pool): Promise<Visit[]> {
  const rows = await q(db, `SELECT ${COLS} ${FROM} WHERE v.deleted_at IS NULL ORDER BY v.visit_date DESC NULLS LAST, v.updated_at DESC`);
  return rows.map(toVisit);
}

export async function getVisit(id: string, db: Db = pool): Promise<Visit | null> {
  const rows = await q(db, `SELECT ${COLS} ${FROM} WHERE v.id = $1 AND v.deleted_at IS NULL`, [id]);
  return rows[0] ? toVisit(rows[0]) : null;
}

export async function createVisit(
  input: VisitInput,
  actor: Actor,
  db: Db = pool,
  source: Visit["source"] = "web",
): Promise<string> {
  return withTx(db, async (tx) => {
    const userId = await ensureAppUser(actor, tx);
    const rows = await q(
      tx,
      `INSERT INTO sales_visit (region, org, dept, visit_date, status, react, contact_pos, contact_name, contact_tel,
         contact_email, memo, next_action, note, source, created_by, updated_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$15) RETURNING id`,
      [...values(input), source, userId],
    );
    const id = rows[0].id as string;
    await audit(userId, "create", "sales_visit", id, { status: input.status, source }, tx);
    return id;
  });
}

export type EditResult = "ok" | "gone" | "locked";

const FIELD_COLS = [
  "region", "org", "dept", "visit_date", "status", "react",
  "contact_pos", "contact_name", "contact_tel", "contact_email", "memo", "next_action", "note",
] as const;

/**
 * Locks the row and checks the add-only rule. 계획·확정 is still a plan: any 영업본부 writer may change it
 * (and record it as 완료). 완료·못만남 already happened: only its author or a 관리자 may fix a mistake.
 */
async function lockForEdit(tx: Db, id: string, userId: string, anyAuthor: boolean): Promise<Row | "gone" | "locked"> {
  const rows = await q(
    tx,
    `SELECT ${FIELD_COLS.map((c) => (c === "visit_date" ? "to_char(visit_date, 'YYYY-MM-DD') AS visit_date" : c)).join(", ")}, created_by
       FROM sales_visit WHERE id = $1 AND deleted_at IS NULL FOR UPDATE`,
    [id],
  );
  const cur = rows[0];
  if (!cur) return "gone";
  if (!isPending(cur.status) && !anyAuthor && cur.created_by !== userId) return "locked";
  return cur;
}

/**
 * 전체 수정 (계획을 고치거나 다녀와서 완료로 바꿀 때, 또는 잘못 적은 것을 고칠 때).
 * 감사 기록에는 바뀐 칸의 이름만 남긴다 (담당자 연락처 등 개인정보 값은 남기지 않음).
 */
export async function updateVisit(id: string, input: VisitInput, actor: Actor, db: Db = pool, anyAuthor = false): Promise<EditResult> {
  return withTx(db, async (tx) => {
    const userId = await ensureAppUser(actor, tx);
    const cur = await lockForEdit(tx, id, userId, anyAuthor);
    if (typeof cur === "string") return cur;
    const next = values(input);
    const changed = FIELD_COLS.filter((c, i) => (cur[c] ?? null) !== (next[i] ?? null));
    if (!changed.length) return "ok";
    await q(
      tx,
      `UPDATE sales_visit SET region=$2, org=$3, dept=$4, visit_date=$5, status=$6, react=$7, contact_pos=$8,
         contact_name=$9, contact_tel=$10, contact_email=$11, memo=$12, next_action=$13, note=$14,
         updated_by=$15, updated_at=now()
       WHERE id=$1`,
      [id, ...next, userId],
    );
    await audit(userId, "update", "sales_visit", id, { from: cur.status, status: input.status, changed }, tx);
    return "ok";
  });
}

/** 상태만 바꾼다 (예: 계획 → 확정). 같은 규칙: 다녀온 기록은 작성자·관리자만. */
export async function setVisitStatus(id: string, status: VisitStatus, actor: Actor, db: Db = pool, anyAuthor = false): Promise<EditResult> {
  return withTx(db, async (tx) => {
    const userId = await ensureAppUser(actor, tx);
    const cur = await lockForEdit(tx, id, userId, anyAuthor);
    if (typeof cur === "string") return cur;
    if (cur.status === status) return "ok";
    await q(tx, "UPDATE sales_visit SET status=$2, updated_by=$3, updated_at=now() WHERE id=$1", [id, status, userId]);
    await audit(userId, "update", "sales_visit", id, { from: cur.status, status, changed: ["status"] }, tx);
    return "ok";
  });
}

/**
 * 지우기 (기록은 남기고 숨김) — 잘못 적은 기록을 거둘 때만. 새 방문은 지우지 말고 새 기록으로 더한다.
 * 작성자 본인만 지울 수 있다 (anyAuthor = 관리자).
 */
export async function deleteVisit(id: string, actor: Actor, db: Db = pool, anyAuthor = false): Promise<boolean> {
  return withTx(db, async (tx) => {
    const userId = await ensureAppUser(actor, tx);
    const rows = await q(
      tx,
      `UPDATE sales_visit SET deleted_at=now(), updated_by=$2
       WHERE id=$1 AND deleted_at IS NULL AND ($3 OR created_by = $2) RETURNING id`,
      [id, userId, anyAuthor],
    );
    if (!rows.length) return false;
    await audit(userId, "delete", "sales_visit", id, {}, tx);
    return true;
  });
}

/* ── 기관 영업 단계 ── */

export async function listTargets(db: Db = pool): Promise<Target[]> {
  const rows = await q(db, "SELECT region, org_key, stage, stage_note, to_char(stage_date, 'YYYY-MM-DD') AS stage_date FROM sales_target");
  return rows.map((r) => ({ region: r.region, orgKey: r.org_key, stage: r.stage, note: r.stage_note ?? "", date: r.stage_date ?? null }));
}

/** 기관 단계 바꾸기 (영업중 · 계약 · 중단). 방문 기록은 건드리지 않는다. */
export async function setTargetStage(
  region: string,
  org: string,
  stage: TargetStage,
  note: string,
  date: string | null,
  actor: Actor,
  db: Db = pool,
): Promise<void> {
  await withTx(db, async (tx) => {
    const userId = await ensureAppUser(actor, tx);
    const rows = await q(
      tx,
      `INSERT INTO sales_target (region, org_key, stage, stage_note, stage_date, updated_by)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (region, org_key) DO UPDATE
         SET stage = EXCLUDED.stage, stage_note = EXCLUDED.stage_note, stage_date = EXCLUDED.stage_date,
             updated_by = EXCLUDED.updated_by, updated_at = now()
       RETURNING id`,
      [region, orgKey(org), stage, note || null, date, userId],
    );
    await audit(userId, "update", "sales_target", rows[0].id, { stage }, tx);
  });
}
