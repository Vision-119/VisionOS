// 요청함 저장소 — work_request(요청)와 notification(알림). SQL 은 이 파일에만 둔다.
// 지우지 않는다: 상태만 바꾸고(닫힘 = cancelled) 바뀐 내용은 audit_log 에 남긴다.
import "server-only";
import { pool, type Db } from "../pg";
import { requestCode, type NewRequestInput, type RequestStatus } from "../requests";
import { audit, q, withTx, type Row } from "./projects";

const SEOUL_TODAY = "(now() AT TIME ZONE 'Asia/Seoul')::date";
const OPEN = "('requested','accepted','in_progress','delayed')";

export type WorkRequest = {
  id: string;
  code: string;
  title: string;
  body: string;
  fromTeam: string | null;
  toTeam: string | null;
  requesterId: string | null;
  requesterName: string | null;
  assigneeName: string | null;
  status: RequestStatus;
  statusNote: string | null;
  dueDate: string | null;
  overdue: boolean;
  createdAt: string;
  updatedAt: string;
  closedAt: string | null;
};

const SELECT = `
  SELECT w.id, w.req_no, w.title, w.detail, w.status, w.status_note, w.due_date::text AS due_date,
         w.created_at, w.updated_at, w.closed_at, w.requester_id,
         fd.app_key AS from_team, td.app_key AS to_team,
         ru.name AS requester_name, au.name AS assignee_name,
         (w.due_date < ${SEOUL_TODAY} AND w.status IN ${OPEN}) AS overdue
    FROM work_request w
    LEFT JOIN department fd ON fd.id = w.from_dept_id
    LEFT JOIN department td ON td.id = w.to_dept_id
    LEFT JOIN app_user ru ON ru.id = w.requester_id
    LEFT JOIN app_user au ON au.id = w.assignee_id`;

const iso = (v: unknown) => (v ? new Date(v as string).toISOString() : null);

function toRequest(r: Row): WorkRequest {
  return {
    id: r.id,
    code: requestCode(r.req_no),
    title: r.title,
    body: typeof r.detail?.text === "string" ? r.detail.text : "",
    fromTeam: r.from_team ?? null,
    toTeam: r.to_team ?? null,
    requesterId: r.requester_id ?? null,
    requesterName: r.requester_name ?? null,
    assigneeName: r.assignee_name ?? null,
    status: r.status,
    statusNote: r.status_note ?? null,
    dueDate: r.due_date ?? null,
    overdue: !!r.overdue,
    createdAt: iso(r.created_at)!,
    updatedAt: iso(r.updated_at)!,
    closedAt: iso(r.closed_at),
  };
}

// 열린 것 먼저(지난 기한·가까운 기한 순), 그다음 최근에 닫힌 것.
const ORDER = `ORDER BY (w.status IN ${OPEN}) DESC, w.due_date ASC NULLS LAST, w.created_at DESC`;

export type RequestFilter =
  | { kind: "received"; teams: string[] }
  | { kind: "sent"; requesterId: string }
  | { kind: "all" };

export async function listRequests(f: RequestFilter, opts: { openOnly?: boolean; limit?: number } = {}, db: Db = pool): Promise<WorkRequest[]> {
  const where: string[] = [];
  const params: unknown[] = [];
  if (f.kind === "received") {
    if (!f.teams.length) return [];
    params.push(f.teams);
    where.push(`td.app_key = ANY($${params.length})`);
  } else if (f.kind === "sent") {
    params.push(f.requesterId);
    where.push(`w.requester_id = $${params.length}`);
  }
  if (opts.openOnly) where.push(`w.status IN ${OPEN}`);
  params.push(Math.min(opts.limit ?? 200, 500));
  const sql = `${SELECT} ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ${ORDER} LIMIT $${params.length}`;
  return (await q(db, sql, params)).map(toRequest);
}

export async function getRequest(id: string, db: Db = pool): Promise<WorkRequest | null> {
  const rows = await q(db, `${SELECT} WHERE w.id = $1`, [id]);
  return rows[0] ? toRequest(rows[0]) : null;
}

/** Open requests addressed to these teams, and how many of them are late (지연 or past due). `null` teams = every team. */
export async function requestCounts(teams: string[] | null, db: Db = pool): Promise<{ open: number; late: number }> {
  if (teams && !teams.length) return { open: 0, late: 0 };
  const rows = await q(
    db,
    `SELECT count(*)::int AS open,
            count(*) FILTER (WHERE w.status = 'delayed' OR w.due_date < ${SEOUL_TODAY})::int AS late
       FROM work_request w
       JOIN department td ON td.id = w.to_dept_id
      WHERE w.status IN ${OPEN} AND ($1::text[] IS NULL OR td.app_key = ANY($1))`,
    [teams],
  );
  return { open: rows[0]?.open ?? 0, late: rows[0]?.late ?? 0 };
}

async function deptId(teamId: string | null, db: Db): Promise<{ id: number; company_id: number | null } | null> {
  if (!teamId) return null;
  const rows = await q(db, "SELECT id, company_id FROM department WHERE app_key = $1", [teamId]);
  return (rows[0] as { id: number; company_id: number | null }) ?? null;
}

/**
 * Who hears about a new request to a department: its active members, plus the 팀장 of its
 * sub-teams (a request to 영업본부 reaches each 영업 팀장, not every 영업 직원).
 */
async function receiversOf(deptIdNum: number, exceptUserId: string, db: Db): Promise<string[]> {
  const rows = await q(
    db,
    `SELECT DISTINCT u.id
       FROM app_user u
       JOIN user_membership m ON m.user_id = u.id AND m.is_primary
       JOIN department d ON d.id = m.department_id
      WHERE u.status = 'active' AND NOT u.is_system AND u.id <> $2
        AND (d.id = $1 OR (d.parent_id = $1 AND u.access_level = 'leader'))`,
    [deptIdNum, exceptUserId],
  );
  return rows.map((r) => r.id as string);
}

type Notice = { level: "urgent" | "check" | "info"; title: string; body?: string; link: string; requestId: string };

async function notify(userIds: string[], n: Notice, db: Db) {
  if (!userIds.length) return;
  await q(
    db,
    `INSERT INTO notification (user_id, level, title, body, link, channel, request_id)
     SELECT unnest($1::uuid[]), $2, $3, $4, $5, 'web', $6`,
    [userIds, n.level, n.title, n.body ?? null, n.link, n.requestId],
  );
}

export type Actor = { id: string; name: string; teamId: string | null };

/** Development test accounts (…@vos.test) have no directory id; their requests are owned by a system row with the same email. Read-only lookup. */
export async function systemUserId(email: string, db: Db = pool): Promise<string | null> {
  const rows = await q(db, "SELECT id FROM app_user WHERE lower(email) = lower($1) AND is_system", [email]);
  return (rows[0]?.id as string) ?? null;
}

/** New request from `actor` (their primary team is the sender) to `input.toTeam`. Returns the new id. */
export async function createRequest(input: NewRequestInput, actor: Actor, db: Db = pool): Promise<{ id: string; code: string }> {
  return withTx(db, async (tx) => {
    const to = await deptId(input.toTeam, tx);
    if (!to) throw new Error("UNKNOWN_TEAM");
    const from = await deptId(actor.teamId, tx);
    const rows = await q(
      tx,
      `INSERT INTO work_request (company_id, from_dept_id, to_dept_id, requester_id, title, detail, due_date)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, req_no`,
      [to.company_id, from?.id ?? null, to.id, actor.id, input.title, JSON.stringify({ text: input.body }), input.dueDate],
    );
    const id = rows[0].id as string;
    const code = requestCode(rows[0].req_no);
    await audit(actor.id, "request.create", "work_request", id, { to: input.toTeam, title: input.title, due: input.dueDate }, tx);
    await notify(
      await receiversOf(to.id, actor.id, tx),
      { level: "check", title: `새 요청 ${code} · ${input.title}`, body: `${actor.name} 님이 보냈습니다.`, link: `/requests?tab=received#${id}`, requestId: id },
      tx,
    );
    return { id, code };
  });
}

const NOTICE_TEXT: Partial<Record<RequestStatus, { verb: string; level: Notice["level"] }>> = {
  accepted: { verb: "접수했습니다", level: "info" },
  in_progress: { verb: "처리를 시작했습니다", level: "info" },
  done: { verb: "완료했습니다", level: "check" },
  delayed: { verb: "지연됩니다", level: "urgent" },
  cancelled: { verb: "닫았습니다", level: "check" },
};

/**
 * Move a request to `to`. `allowed(from)` re-checks the move against the row as locked,
 * so two people clicking at once cannot skip a step. Returns false when the move no longer applies.
 */
export async function changeStatus(
  id: string,
  to: RequestStatus,
  note: string | null,
  actor: Actor,
  allowed: (from: RequestStatus, r: { toTeam: string | null; requesterId: string | null }) => boolean,
  db: Db = pool,
): Promise<boolean> {
  return withTx(db, async (tx) => {
    const rows = await q(
      tx,
      `SELECT w.status, w.requester_id, w.req_no, w.title, td.app_key AS to_team
         FROM work_request w LEFT JOIN department td ON td.id = w.to_dept_id
        WHERE w.id = $1 FOR UPDATE OF w`,
      [id],
    );
    const cur = rows[0];
    if (!cur || !allowed(cur.status, { toTeam: cur.to_team, requesterId: cur.requester_id })) return false;
    await q(
      tx,
      `UPDATE work_request
          SET status = $2,
              status_note = CASE WHEN $3::text IS NOT NULL THEN $3 ELSE status_note END,
              delay_reason = CASE WHEN $2 = 'delayed' THEN $3 ELSE delay_reason END,
              assignee_id = CASE WHEN $2 = 'accepted' THEN $4::uuid ELSE assignee_id END,
              accepted_at = CASE WHEN $2 = 'accepted' THEN now() ELSE accepted_at END,
              closed_at = CASE WHEN $2 IN ('done','cancelled') THEN now() ELSE NULL END,
              updated_at = now()
        WHERE id = $1`,
      [id, to, note, actor.id],
    );
    await audit(actor.id, "request.status", "work_request", id, { from: cur.status, to, note }, tx);
    const text = NOTICE_TEXT[to];
    if (text && cur.requester_id && cur.requester_id !== actor.id) {
      const code = requestCode(cur.req_no);
      await notify(
        [cur.requester_id],
        { level: text.level, title: `${code} · ${actor.name} 님이 ${text.verb}`, body: note ?? cur.title, link: `/requests?tab=sent#${id}`, requestId: id },
        tx,
      );
    }
    return true;
  });
}

/* ---------- 알림 ---------- */

export type Notification = { id: number; level: "urgent" | "check" | "info"; title: string; body: string | null; link: string | null; createdAt: string; read: boolean };

export async function notificationsFor(userId: string, limit = 12, db: Db = pool): Promise<{ unread: number; items: Notification[] }> {
  const [count, rows] = await Promise.all([
    q(db, "SELECT count(*)::int AS n FROM notification WHERE user_id = $1 AND channel = 'web' AND read_at IS NULL", [userId]),
    q(
      db,
      `SELECT id, level, title, body, link, created_at, read_at
         FROM notification WHERE user_id = $1 AND channel = 'web'
        ORDER BY created_at DESC LIMIT $2`,
      [userId, limit],
    ),
  ]);
  return {
    unread: count[0]?.n ?? 0,
    items: rows.map((r) => ({
      id: Number(r.id),
      level: r.level,
      title: r.title ?? "",
      body: r.body ?? null,
      link: r.link ?? null,
      createdAt: iso(r.created_at)!,
      read: !!r.read_at,
    })),
  };
}

/** Mark one (id) or all of the user's web notifications read. Only touches the user's own rows. */
export async function markNotificationsRead(userId: string, id: number | null, db: Db = pool): Promise<void> {
  await q(
    db,
    `UPDATE notification SET read_at = now()
      WHERE user_id = $1 AND channel = 'web' AND read_at IS NULL AND ($2::bigint IS NULL OR id = $2)`,
    [userId, id],
  );
}
