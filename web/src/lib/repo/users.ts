// 직원 명부 저장소 — 로그인·세션·관리자 화면·조직도가 읽는 사람 정보. SQL 은 이 파일에만 둔다.
// 표: app_user(사람, access_level = 권한 등급) · user_membership(소속, 주 소속 1개) · department(부서, app_key = 포털 팀 id).
// 권한 등급 (V10): super_admin 수퍼관리자 · admin 관리자 → 포털 역할 관리자, leader → 팀장(본부장), member → 팀원.
// 비밀번호 해시는 이 파일 밖으로 내보내지 않는다 (getPasswordHash 만 예외: 로그인 확인용).
import "server-only";
import { cache } from "react";
import type { AccessLevel, Role, User } from "../../types";
import { pool, type Db } from "../pg";
import { audit, q, withTx, type Row } from "./projects";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (id: string) => UUID.test(id);

export type UserStatus = "active" | "leave" | "retired";
export const ACCESS_LEVELS: AccessLevel[] = ["super_admin", "admin", "leader", "member"];
export const isAdminLevel = (l: AccessLevel) => l === "super_admin" || l === "admin";
const roleOf = (l: AccessLevel): Role => (isAdminLevel(l) ? "admin" : l);

export type DirectoryUser = User & { level: AccessLevel; status: UserStatus; company: string | null; lastLoginAt: string | null; hasPassword: boolean; sessionVersion: number };

const SELECT = `
  SELECT u.id, u.email, u.name, coalesce(u.position, '') AS position, u.access_level,
         coalesce(u.ext, '') AS ext, u.is_system, u.status, u.last_login_at,
         (u.password_hash IS NOT NULL) AS has_password, u.session_version,
         d.app_key AS team_id, c.code AS company
    FROM app_user u
    LEFT JOIN user_membership m ON m.user_id = u.id AND m.is_primary
    LEFT JOIN department d ON d.id = m.department_id
    LEFT JOIN company c ON c.id = u.company_id`;

function toUser(r: Row): DirectoryUser {
  const level = r.access_level as AccessLevel;
  return {
    id: r.id,
    email: r.email,
    name: r.name,
    title: r.position,
    ext: r.ext,
    role: roleOf(level),
    level,
    superAdmin: level === "super_admin" || undefined,
    teamId: r.team_id ?? null,
    system: r.is_system || undefined,
    status: r.status,
    company: r.company ?? null,
    lastLoginAt: r.last_login_at ? new Date(r.last_login_at).toISOString() : null,
    hasPassword: r.has_password,
    sessionVersion: r.session_version,
  };
}

/** One active user by id (cached per request: the session is read many times per page). */
export const getUserById = cache(async (id: string): Promise<DirectoryUser | null> => {
  if (!isUuid(id)) return null;
  const rows = await q(pool, `${SELECT} WHERE u.id = $1 AND u.status = 'active'`, [id]);
  return rows[0] ? toUser(rows[0]) : null;
});

/** The active user who signs in with this address (app_user.email; V12 removed login aliases). */
export async function findUserByLogin(email: string, db: Db = pool): Promise<DirectoryUser | null> {
  const e = email.trim().toLowerCase();
  if (!e) return null;
  // Test accounts (…@vos.test) only sign in from lib/testAccounts.ts, never from the database.
  if (e.endsWith("@vos.test")) return null;
  const rows = await q(db, `${SELECT} WHERE lower(u.email) = $1 AND u.status = 'active' LIMIT 1`, [e]);
  return rows[0] ? toUser(rows[0]) : null;
}

/** Everyone (active by default), in department order then seniority is applied by callers. */
export const listUsers = cache(async (opts: { includeInactive?: boolean } = {}): Promise<DirectoryUser[]> => {
  const where = opts.includeInactive ? "" : "WHERE u.status = 'active'";
  const rows = await q(pool, `${SELECT} ${where} ORDER BY d.sort_order NULLS FIRST, u.name`);
  return rows.map(toUser);
});

export async function usersInTeam(teamId: string): Promise<DirectoryUser[]> {
  return (await listUsers()).filter((u) => u.teamId === teamId);
}

export async function getPasswordHash(id: string, db: Db = pool): Promise<string | null> {
  if (!isUuid(id)) return null;
  const rows = await q(db, "SELECT password_hash FROM app_user WHERE id = $1 AND status = 'active'", [id]);
  return (rows[0]?.password_hash as string | null) ?? null;
}

/** Saves a new password hash (first login, or a reset). The hash itself never goes to the audit log.
 * Ends every other login of this person; returns the new session version for the caller's own cookie. */
export async function setPasswordHash(id: string, hash: string, db: Db = pool): Promise<number> {
  return withTx(db, async (tx) => {
    const rows = await q(
      tx,
      `UPDATE app_user SET password_hash = $2, password_set_at = now(), session_version = session_version + 1, updated_at = now()
        WHERE id = $1 RETURNING session_version`,
      [id, hash],
    );
    await audit(id, "password_set", "app_user", id, {}, tx);
    return rows[0].session_version as number;
  });
}

/** 관리자: clears the password so the person signs in with the temporary password and chooses a new one.
 * Every browser where they were signed in is signed out. */
export async function resetPassword(id: string, actorId: string | null, db: Db = pool): Promise<void> {
  await withTx(db, async (tx) => {
    await q(tx, "UPDATE app_user SET password_hash = NULL, password_set_at = NULL, session_version = session_version + 1, updated_at = now() WHERE id = $1", [id]);
    await audit(actorId, "password_reset", "app_user", id, {}, tx);
  });
}

export async function recordLogin(id: string, method: "password" | "microsoft", db: Db = pool): Promise<void> {
  await q(db, "UPDATE app_user SET last_login_at = now() WHERE id = $1", [id]);
  await audit(id, "login", "app_user", id, { method }, db);
}

/* ── 로그인 잠금 (V9 login_attempt) ── */

export const LOGIN_WINDOW_MIN = 15;
export const MAX_FAILS_PER_EMAIL = 5;
export const MAX_FAILS_PER_IP = 30;

export type AttemptReason = "bad_password" | "unknown" | "first_login_closed" | "locked" | "first_login" | null;

/** True when this address or this IP has failed too often in the last 15 minutes (a success resets the address). */
export async function loginLocked(email: string, ip: string | null, db: Db = pool): Promise<boolean> {
  const rows = await q(
    db,
    `SELECT
       (SELECT count(*)::int FROM login_attempt a
         WHERE a.email = $1 AND NOT a.ok AND a.at > now() - make_interval(mins => $3)
           AND a.at > coalesce((SELECT max(at) FROM login_attempt WHERE email = $1 AND ok), '-infinity')) AS by_email,
       (SELECT count(*)::int FROM login_attempt a
         WHERE $2::text IS NOT NULL AND a.ip = $2 AND NOT a.ok AND a.at > now() - make_interval(mins => $3)) AS by_ip`,
    [email.trim().toLowerCase(), ip, LOGIN_WINDOW_MIN],
  );
  return rows[0].by_email >= MAX_FAILS_PER_EMAIL || rows[0].by_ip >= MAX_FAILS_PER_IP;
}

/** One line per password sign-in attempt. The password itself is never stored. */
export async function recordAttempt(email: string, ip: string | null, ok: boolean, reason: AttemptReason, db: Db = pool): Promise<void> {
  await q(db, "INSERT INTO login_attempt (email, ip, ok, reason) VALUES ($1, $2, $3, $4)", [
    email.trim().toLowerCase().slice(0, 320),
    ip?.slice(0, 64) ?? null,
    ok,
    reason,
  ]);
}

export type AccessChange = { level: AccessLevel; teamId: string | null; status: UserStatus };

async function departmentId(tx: Db, teamId: string): Promise<number> {
  const rows = await q(tx, "SELECT id FROM department WHERE app_key = $1", [teamId]);
  if (!rows[0]) throw new Error(`unknown team: ${teamId}`);
  return rows[0].id as number;
}

async function superAdminCount(tx: Db, exceptId?: string): Promise<number> {
  const rows = await q(
    tx,
    `SELECT count(*)::int AS n FROM app_user
      WHERE access_level = 'super_admin' AND status = 'active' AND ($1::uuid IS NULL OR id <> $1::uuid)`,
    [exceptId ?? null],
  );
  return rows[0].n as number;
}

/** The current 권한 등급 of a person (locked for the rest of the transaction), or null. */
export async function levelOf(id: string, db: Db = pool): Promise<AccessLevel | null> {
  if (!isUuid(id)) return null;
  const rows = await q(db, "SELECT access_level FROM app_user WHERE id = $1", [id]);
  return (rows[0]?.access_level as AccessLevel) ?? null;
}

/** Writes 소속·권한 등급·상태 together. Refuses to leave the company without an active 수퍼관리자. */
async function writeAccess(tx: Db, id: string, a: AccessChange): Promise<void> {
  const cur = (await q(tx, "SELECT access_level FROM app_user WHERE id = $1 FOR UPDATE", [id]))[0]?.access_level;
  if (cur === "super_admin" && (a.level !== "super_admin" || a.status !== "active") && (await superAdminCount(tx, id)) === 0) {
    throw new Error("LAST_SUPER_ADMIN");
  }
  await q(tx, "DELETE FROM user_membership WHERE user_id = $1 AND is_primary", [id]);
  if (a.teamId) {
    // A 부 소속 row in the same department becomes the 주 소속 (otherwise the primary key would clash).
    await q(
      tx,
      `INSERT INTO user_membership (user_id, department_id, is_primary) VALUES ($1, $2, true)
       ON CONFLICT (user_id, department_id) DO UPDATE SET is_primary = true`,
      [id, await departmentId(tx, a.teamId)],
    );
  }
  await q(
    tx,
    `UPDATE app_user SET access_level = $2, status = $3, left_on = CASE WHEN $3 = 'retired' THEN coalesce(left_on, current_date) END,
            session_version = session_version + (status IS DISTINCT FROM $3)::int,
            updated_at = now() WHERE id = $1`,
    [id, a.level, a.status],
  );
}

export async function updateAccess(id: string, a: AccessChange, actorId: string | null, db: Db = pool): Promise<void> {
  await withTx(db, async (tx) => {
    await writeAccess(tx, id, a);
    await audit(actorId, "update", "app_user", id, { level: a.level, teamId: a.teamId, status: a.status }, tx);
  });
}

export type NewUser = { email: string; name: string; position: string; ext: string; teamId: string | null; level: AccessLevel };

/** 관리자: adds a person. They sign in first with the temporary password and choose their own. */
export async function createUser(u: NewUser, actorId: string | null, db: Db = pool): Promise<string> {
  return withTx(db, async (tx) => {
    const rows = await q(
      tx,
      `INSERT INTO app_user (email, name, position, ext, joined_on) VALUES (lower($1), $2, nullif($3, ''), nullif($4, ''), current_date)
       RETURNING id`,
      [u.email.trim(), u.name.trim(), u.position.trim(), u.ext.trim()],
    );
    const id = rows[0].id as string;
    await writeAccess(tx, id, { level: u.level, teamId: u.teamId, status: "active" });
    await audit(actorId, "create", "app_user", id, { level: u.level, teamId: u.teamId }, tx);
    return id;
  });
}
