import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Client } from "pg";
import {
  addComment,
  applyFolderSync,
  createProject,
  ensureAppUser,
  getProject,
  linkCandidate,
  listProjects,
  type Actor,
  type NewProject,
} from "./projects";
import type { ZPayload } from "../sales/folderSync";

const URL = process.env.TEST_DATABASE_URL;
// Not …@vos.test: test accounts may not write outside a local DATABASE_URL (ensureAppUser).
const actor: Actor = { email: "repo-test@example.test", name: "홍길동" };

// 실행마다 달라지는 값: 이미 커밋된 개발용 가짜 자료와 겹치지 않게 한다.
const RUN = crypto.randomUUID().slice(0, 8);
const cno = () => `T-${crypto.randomUUID().slice(0, 8)}`;

const baseNo = cno();
const base: NewProject = { type: "nap", lead: false, client: "가상시청", name: "테스트 사업", contractNo: baseNo };

describe.skipIf(!URL)("projects repository (DB)", () => {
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

  // 이미 커밋된 실제 감사 기록과 섞이지 않도록, 테스트 시작 시점의 최대 id 이후만 센다.
  let auditFloor = 0;
  beforeEach(async () => {
    auditFloor = Number((await db.query("SELECT COALESCE(max(id), 0) AS m FROM audit_log")).rows[0].m);
  });
  const auditCount = async (action: string) =>
    Number((await db.query("SELECT count(*) AS n FROM audit_log WHERE action = $1 AND id > $2", [action, auditFloor])).rows[0].n);

  it("create -> list shows it as pending", async () => {
    const r = await createProject(base, actor, db);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const row = (await listProjects(db)).find((p) => p.id === r.id);
    expect(row).toMatchObject({ name: "테스트 사업", client: "가상시청", type: "nap", status: "run", stage: 0, folderLink: "pending", nasPath: null });
    expect(row?.docsTotal).toBe(7);
    expect(row?.docsDone).toBe(0);
  });

  it("lead flag is stored in basic_info and uses lead stages", async () => {
    const r = await createProject({ ...base, lead: true, contractNo: cno() }, actor, db);
    if (!r.ok) throw new Error("create failed");
    const row = (await listProjects(db)).find((p) => p.id === r.id);
    expect(row?.status).toBe("lead");
    const raw = await db.query("SELECT status, stage, basic_info FROM project WHERE id = $1", [r.id]);
    expect(raw.rows[0]).toMatchObject({ status: "open", stage: 0 });
    expect(raw.rows[0].basic_info.lead).toBe(true);
  });

  it("rejects duplicate contract_no", async () => {
    expect((await createProject(base, actor, db)).ok).toBe(true);
    const again = await createProject({ ...base, name: "다른 사업" }, actor, db);
    expect(again).toEqual({ ok: false, error: "duplicate_contract_no" });
  });

  it("comment appears in getProject().events", async () => {
    const r = await createProject(base, actor, db);
    if (!r.ok) throw new Error("create failed");
    await addComment(r.id, "확인했습니다", actor, db);
    const d = await getProject(r.id, db);
    const ev = d?.events.find((e) => e.kind === "comment");
    expect(ev).toMatchObject({ text: "확인했습니다", actor: "홍길동" });
  });

  it("getProject returns null for unknown id", async () => {
    expect(await getProject("00000000-0000-0000-0000-000000000000", db)).toBeNull();
  });

  it("every write leaves an audit_log row with the actor's app_user.id", async () => {
    const r = await createProject(base, actor, db);
    if (!r.ok) throw new Error("create failed");
    await addComment(r.id, "메모", actor, db);
    const uid = await ensureAppUser(actor, db);
    const rows = (await db.query("SELECT action, user_id, target_id FROM audit_log WHERE target_id = $1", [r.id])).rows;
    expect(rows.length).toBeGreaterThanOrEqual(2);
    expect(rows.every((x) => x.user_id === uid)).toBe(true);
  });

  it("ensureAppUser twice returns the same id", async () => {
    const a = await ensureAppUser(actor, db);
    const b = await ensureAppUser({ ...actor, name: "홍길동2" }, db);
    expect(a).toBe(b);
  });

  const payload = (id: string, at: string): ZPayload => ({
    ok: true,
    at,
    items: [
      {
        path: `Z:/02.영업본부/2026년/A. 납품/가상시청-${RUN}/01. 테스트 사업`,
        name: "01. 테스트 사업",
        num: "01",
        type: "nap",
        client: "가상시청",
        dept: "가상과",
        subs: ["01. 견적서", "02. 발주서"],
        vosProjectId: id,
      },
    ],
  });

  it("sync with marker links the project and sets stage", async () => {
    const r = await createProject(base, actor, db);
    if (!r.ok) throw new Error("create failed");
    const res = await applyFolderSync(payload(r.id, "2099-01-01T01:00:00Z"), db);
    expect(res).toMatchObject({ skipped: false, linked: 1 });
    const d = await getProject(r.id, db);
    expect(d).toMatchObject({ folderLink: "linked", stage: 1, docsDone: 2 });
    expect(d?.nasPath).toContain("테스트 사업");
    expect(d?.events.some((e) => e.kind === "folder_linked")).toBe(true);
    expect(await auditCount("sync")).toBe(1);
  });

  it("same payload twice is skipped and adds no events", async () => {
    const r = await createProject(base, actor, db);
    if (!r.ok) throw new Error("create failed");
    const p = payload(r.id, "2099-01-01T02:00:00Z");
    await applyFolderSync(p, db);
    const before = (await getProject(r.id, db))?.events.length;
    const res = await applyFolderSync(p, db);
    expect(res.skipped).toBe(true);
    expect((await getProject(r.id, db))?.events.length).toBe(before);
    expect(await auditCount("sync")).toBe(1);
  });

  it("an older payload after a newer one is skipped and last_at stays", async () => {
    const r = await createProject(base, actor, db);
    if (!r.ok) throw new Error("create failed");
    await applyFolderSync(payload(r.id, "2099-01-01T10:00:00Z"), db);
    const res = await applyFolderSync(payload(r.id, "2099-01-01T09:00:00Z"), db);
    expect(res.skipped).toBe(true);
    const last = await db.query("SELECT last_at FROM sync_state WHERE source = 'z'");
    expect(new Date(last.rows[0].last_at).toISOString()).toBe("2099-01-01T10:00:00.000Z");
  });

  it("an invalid payload writes nothing", async () => {
    await expect(applyFolderSync({ ok: true, at: "2099-01-01T11:00:00Z", items: [] }, db)).rejects.toThrow("empty payload");
    expect(await auditCount("sync")).toBe(0);
  });

  it("a newer payload with unchanged state adds no event", async () => {
    const r = await createProject(base, actor, db);
    if (!r.ok) throw new Error("create failed");
    await applyFolderSync(payload(r.id, "2099-01-01T03:00:00Z"), db);
    const before = (await getProject(r.id, db))?.events.length;
    const res = await applyFolderSync(payload(r.id, "2099-01-01T03:05:00Z"), db);
    expect(res.skipped).toBe(false);
    expect((await getProject(r.id, db))?.events.length).toBe(before);
  });

  it("a changed folder records folder_changed", async () => {
    const r = await createProject(base, actor, db);
    if (!r.ok) throw new Error("create failed");
    await applyFolderSync(payload(r.id, "2099-01-01T04:00:00Z"), db);
    const p2 = payload(r.id, "2099-01-01T04:05:00Z");
    p2.items[0].suffix = "정산완료(261205)";
    await applyFolderSync(p2, db);
    const d = await getProject(r.id, db);
    expect(d?.status).toBe("done");
    expect(d?.tag).toBe("정산완료(261205)");
    expect(d?.events.some((e) => e.kind === "folder_changed")).toBe(true);
  });

  it("unknown folder creates a project; missing is recorded once; candidate can be linked", async () => {
    const mk = await createProject({ ...base, contractNo: cno() }, actor, db);
    if (!mk.ok) throw new Error("create failed");
    // sync 1: links mk
    await applyFolderSync(payload(mk.id, "2099-01-01T05:00:00Z"), db);
    // sync 2: other folder only -> mk missing, new project created
    const other: ZPayload = {
      ok: true,
      at: "2099-01-01T05:05:00Z",
      items: [{ path: `Z:/02.영업본부/2026년/A. 납품/가상군청-${RUN}/05. 새 사업`, name: "05. 새 사업", num: "05", type: "nap", client: "가상군청" }],
    };
    const r2 = await applyFolderSync(other, db);
    expect(r2.created).toBe(1);
    expect(r2.missing).toBeGreaterThanOrEqual(1);
    other.at = "2099-01-01T05:10:00Z";
    await applyFolderSync(other, db);
    const d = await getProject(mk.id, db);
    expect(d?.events.filter((e) => e.kind === "folder_missing").length).toBe(1);
    const created = (await listProjects(db)).find((p) => p.nasPath?.includes(`-${RUN}/05.`));
    expect(created).toMatchObject({ client: "가상군청", folderLink: "linked" });

    // candidate: pending project whose client+name match a folder with no marker
    const pend = await createProject({ ...base, name: `후보 사업 ${RUN}`, contractNo: cno() }, actor, db);
    if (!pend.ok) throw new Error("create failed");
    const cand: ZPayload = {
      ok: true,
      at: "2099-01-01T05:20:00Z",
      items: [
        ...other.items,
        { path: `Z:/02.영업본부/2026년/A. 납품/가상시청-${RUN}/07. 후보 사업 ${RUN}`, name: `07. 후보 사업 ${RUN}`, num: "07", type: "nap", client: "가상시청" },
      ],
    };
    const r3 = await applyFolderSync(cand, db);
    expect(r3.candidates).toBe(1);
    expect((await getProject(pend.id, db))?.folderLink).toBe("candidate");
    await linkCandidate(pend.id, actor, db);
    const after = await getProject(pend.id, db);
    expect(after).toMatchObject({ folderLink: "linked", candidatePath: null });
    expect(after?.nasPath).toContain("07. 후보 사업");
  });
  const folderItem = (name: string, id?: string): ZPayload["items"][number] => ({
    path: `Z:/02.영업본부/2026년/A. 납품/가상시청-${RUN}/${name}`,
    name,
    num: name.slice(0, 2),
    type: "nap",
    client: "가상시청",
    subs: [],
    ...(id ? { vosProjectId: id } : {}),
  });

  it("marker onto a folder held by another project releases that project (no unique clash)", async () => {
    const f = folderItem("01. 충돌 사업");
    await applyFolderSync({ ok: true, at: "2099-02-01T01:00:00Z", items: [f] }, db);
    const P = (await listProjects(db)).find((x) => x.nasPath === f.path);
    if (!P) throw new Error("P not created");
    const W = await createProject({ ...base, contractNo: cno() }, actor, db);
    if (!W.ok) throw new Error("create failed");

    const res = await applyFolderSync({ ok: true, at: "2099-02-01T02:00:00Z", items: [folderItem("01. 충돌 사업", W.id)] }, db);
    expect(res.skipped).toBe(false);
    expect(await getProject(W.id, db)).toMatchObject({ folderLink: "linked", nasPath: f.path });
    const p = await getProject(P.id, db);
    expect(p).toMatchObject({ folderLink: "pending", nasPath: null });
    expect(p?.events.some((e) => e.kind === "folder_changed")).toBe(true);
  });

  it("two projects swapping folders in one sync both succeed", async () => {
    const a = folderItem("01. 사업 가");
    const b = folderItem("02. 사업 나");
    await applyFolderSync({ ok: true, at: "2099-02-02T01:00:00Z", items: [a, b] }, db);
    const all = await listProjects(db);
    const A = all.find((x) => x.nasPath === a.path);
    const B = all.find((x) => x.nasPath === b.path);
    if (!A || !B) throw new Error("not created");
    const res = await applyFolderSync(
      { ok: true, at: "2099-02-02T02:00:00Z", items: [folderItem("01. 사업 가", B.id), folderItem("02. 사업 나", A.id)] },
      db,
    );
    expect(res.skipped).toBe(false);
    expect((await getProject(A.id, db))?.nasPath).toBe(b.path);
    expect((await getProject(B.id, db))?.nasPath).toBe(a.path);
  });
});
