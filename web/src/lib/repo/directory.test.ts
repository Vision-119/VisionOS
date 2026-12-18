// 직원 명부 · 로그인 잠금 · 요청함 · 영업보고 저장소의 권한과 무결성 (로컬 Docker DB 에서만: TEST_DATABASE_URL).
// 테스트마다 트랜잭션을 열고 끝나면 되돌리므로 DB 에 아무것도 남지 않는다.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Client } from "pg";
import { canMove, sideOf } from "../requests";
import type { VisitInput } from "../sales/visits";
import type { AccessLevel, User } from "../../types";
import { changeStatus, createRequest, notificationsFor } from "./requests";
import { createUser, loginLocked, MAX_FAILS_PER_EMAIL, recordAttempt, resetPassword, setPasswordHash, updateAccess } from "./users";
import { createVisit, deleteVisit, setVisitStatus, updateVisit } from "./visits";

const URL = process.env.TEST_DATABASE_URL;
const tag = () => crypto.randomUUID().slice(0, 8);

describe.skipIf(!URL)("directory · login guard · requests · visits (DB)", () => {
  let db: Client;
  beforeEach(async () => {
    db = new Client({ connectionString: URL });
    await db.connect();
    await db.query("BEGIN");
  });
  afterEach(async () => {
    await db.query("ROLLBACK");
    await db.end();
  });

  const person = async (teamId: string | null, level: AccessLevel = "member") => {
    const email = `t-${tag()}@example.test`;
    const id = await createUser({ email, name: `사람${tag()}`, position: "", ext: "", teamId, level }, null, db);
    const role: User["role"] = level === "super_admin" || level === "admin" ? "admin" : level;
    return { id, email, name: "사람", teamId, role, level };
  };
  const levelIn = async (id: string) => (await db.query("SELECT access_level FROM app_user WHERE id = $1", [id])).rows[0].access_level;

  /* ── 직원 명부 ── */

  it("refuses to remove the last active 수퍼관리자", async () => {
    const me = await person(null, "super_admin");
    // Only this transaction sees it: every other 수퍼관리자 retired.
    await db.query("UPDATE app_user SET status = 'retired' WHERE id <> $1 AND access_level = 'super_admin'", [me.id]);
    await expect(updateAccess(me.id, { level: "admin", teamId: null, status: "active" }, null, db)).rejects.toThrow("LAST_SUPER_ADMIN");
    await expect(updateAccess(me.id, { level: "super_admin", teamId: null, status: "retired" }, null, db)).rejects.toThrow("LAST_SUPER_ADMIN");
    // With a second 수퍼관리자 it is allowed.
    await person(null, "super_admin");
    await updateAccess(me.id, { level: "admin", teamId: null, status: "active" }, null, db);
    expect(await levelIn(me.id)).toBe("admin");
  });

  it("stores the four levels in app_user.access_level and maps them to portal roles", async () => {
    for (const level of ["super_admin", "admin", "leader", "member"] as const) {
      const p = await person(level === "leader" || level === "member" ? "pr" : null, level);
      expect(await levelIn(p.id)).toBe(level);
    }
    await expect(db.query("INSERT INTO app_user (email, name, access_level) VALUES ('bad@example.test', 'x', 'owner')")).rejects.toThrow();
  });

  it("password set/reset and status changes bump session_version (ending existing logins); level and team changes don't", async () => {
    const p = await person("pr");
    const version = async () => (await db.query("SELECT session_version FROM app_user WHERE id = $1", [p.id])).rows[0].session_version;
    const v0 = await version();
    expect(await setPasswordHash(p.id, "scrypt$test", db)).toBe(v0 + 1);
    await resetPassword(p.id, null, db);
    expect(await version()).toBe(v0 + 2);
    await updateAccess(p.id, { level: "leader", teamId: "management", status: "active" }, null, db);
    expect(await version()).toBe(v0 + 2);
    await updateAccess(p.id, { level: "leader", teamId: "management", status: "leave" }, null, db);
    expect(await version()).toBe(v0 + 3);
  });

  it("moving someone into a department they already belong to as 부 소속 makes it the 주 소속", async () => {
    const p = await person("management");
    const pr = (await db.query("SELECT id FROM department WHERE app_key = 'pr'")).rows[0].id;
    await db.query("INSERT INTO user_membership (user_id, department_id, is_primary) VALUES ($1, $2, false)", [p.id, pr]);
    await updateAccess(p.id, { level: "leader", teamId: "pr", status: "active" }, null, db);
    const rows = (await db.query("SELECT department_id, is_primary FROM user_membership WHERE user_id = $1", [p.id])).rows;
    expect(rows).toEqual([{ department_id: pr, is_primary: true }]);
    expect(await levelIn(p.id)).toBe("leader");
  });

  /* ── 로그인 잠금 ── */

  it("app_user.company_id follows the 주 소속 department's company (V13 trigger) and stays when the 소속 is removed", async () => {
    const companyOf = async (id: string) =>
      (await db.query("SELECT c.code FROM app_user u LEFT JOIN company c ON c.id = u.company_id WHERE u.id = $1", [id])).rows[0].code;
    const p = await person("pr");
    expect(await companyOf(p.id)).toBe("VISION");
    await updateAccess(p.id, { level: "member", teamId: "sogong", status: "active" }, null, db);
    expect(await companyOf(p.id)).toBe("SOGONG");
    await updateAccess(p.id, { level: "member", teamId: "udpsys", status: "active" }, null, db);
    expect(await companyOf(p.id)).toBe("UDPSYS");
    await updateAccess(p.id, { level: "member", teamId: null, status: "active" }, null, db);
    expect(await companyOf(p.id)).toBe("UDPSYS");
    expect(await companyOf((await person(null)).id)).toBeNull();
  });

  it("locks an address after repeated failures, and a success resets it", async () => {
    const email = `lock-${tag()}@example.test`;
    for (let i = 0; i < MAX_FAILS_PER_EMAIL - 1; i++) await recordAttempt(email, null, false, "bad_password", db);
    expect(await loginLocked(email, null, db)).toBe(false);
    await recordAttempt(email, null, false, "bad_password", db);
    expect(await loginLocked(email, null, db)).toBe(true);
    await recordAttempt(email, null, true, null, db);
    expect(await loginLocked(email, null, db)).toBe(false);
  });

  /* ── 요청함 ── */

  it("a request to 영업본부 notifies its staff and sub-team 팀장, not sub-team 팀원", async () => {
    const sender = await person("management");
    const salesStaff = await person("sales");
    const prLeader = await person("pr", "leader");
    const prMember = await person("pr");
    await createRequest({ toTeam: "sales", title: "견적 부탁", body: "", dueDate: null }, { id: sender.id, name: "보낸이", teamId: "management" }, db);
    const unread = async (id: string) => (await notificationsFor(id, 12, db)).unread;
    expect(await unread(salesStaff.id)).toBe(1);
    expect(await unread(prLeader.id)).toBe(1);
    expect(await unread(prMember.id)).toBe(0);
    expect(await unread(sender.id)).toBe(0);
  });

  it("status changes follow the receiver rule and notify the requester", async () => {
    const sender = await person("management");
    const prMember = await person("pr");
    const prLeader = await person("pr", "leader");
    const { id } = await createRequest(
      { toTeam: "sales", title: "자료 요청", body: "", dueDate: null },
      { id: sender.id, name: "보낸이", teamId: "management" },
      db,
    );
    const as = (u: { id: string; teamId: string | null; role: User["role"] }) =>
      ({ id: u.id, name: "x", title: "", email: "x@example.test", ext: "", role: u.role, teamId: u.teamId }) as User;
    const move = (u: typeof prMember, to: "accepted") =>
      changeStatus(id, to, null, { id: u.id, name: "처리자", teamId: u.teamId }, (from, r) => canMove(from, to, sideOf(as(u), u.id, r)), db);

    expect(await move(prMember, "accepted")).toBe(false); // 하위 팀 팀원은 영업본부 요청을 접수하지 못함
    expect(await move(prLeader, "accepted")).toBe(true);
    expect(await move(prLeader, "accepted")).toBe(false); // 이미 접수됨: 같은 단계를 두 번 밟지 않음
    expect((await notificationsFor(sender.id, 12, db)).unread).toBe(1);
  });

  /* ── 영업보고: 더하기만 ── */

  const visit = (over: Partial<VisitInput> = {}): VisitInput => ({
    region: "경기", org: `가상시청${tag()}`, dept: "", date: "2026-12-01", status: "완료", react: null,
    pos: "", name: "", tel: "", email: "", memo: "면담", next: "", note: "",
    ...over,
  });

  it("someone else's 완료 record cannot be edited; the author and a 관리자 can", async () => {
    const author = { email: `a-${tag()}@example.test`, name: "작성자" };
    const other = { email: `b-${tag()}@example.test`, name: "다른사람" };
    const id = await createVisit(visit(), author, db);
    expect(await updateVisit(id, visit({ memo: "바꿈" }), other, db)).toBe("locked");
    expect(await setVisitStatus(id, "못만남", other, db)).toBe("locked");
    expect(await updateVisit(id, visit({ memo: "바꿈" }), author, db)).toBe("ok");
    expect(await updateVisit(id, visit({ memo: "관리자" }), other, db, true)).toBe("ok");
  });

  it("anyone in sales can complete a 계획, and the audit names the changed fields only", async () => {
    const author = { email: `a-${tag()}@example.test`, name: "작성자" };
    const other = { email: `b-${tag()}@example.test`, name: "다른사람" };
    const plan = visit({ status: "계획", date: null, tel: "010-0000-0000" });
    const id = await createVisit(plan, author, db);
    expect(await updateVisit(id, { ...plan, status: "완료", date: "2026-12-14", tel: "010-1111-1111" }, other, db)).toBe("ok");
    const audit = (await db.query("SELECT detail FROM audit_log WHERE target_id = $1 AND action = 'update'", [id])).rows[0].detail;
    expect(audit.changed.sort()).toEqual(["contact_tel", "status", "visit_date"]);
    expect(JSON.stringify(audit)).not.toContain("010-");
  });

  it("only the author (or a 관리자) can delete", async () => {
    const author = { email: `a-${tag()}@example.test`, name: "작성자" };
    const other = { email: `b-${tag()}@example.test`, name: "다른사람" };
    const id = await createVisit(visit(), author, db);
    expect(await deleteVisit(id, other, db)).toBe(false);
    expect(await deleteVisit(id, author, db)).toBe(true);
    expect(await updateVisit(id, visit(), author, db)).toBe("gone");
  });
});
