import { describe, expect, it } from "vitest";
import {
  folderState,
  planSync,
  zN,
  type KnownProject,
  type SyncAction,
  type ZItem,
  type ZPayload,
} from "./folderSync";

const P = "Z:/02.영업본부/가상시청";

const item = (over: Partial<ZItem> & { name: string }): ZItem => ({
  path: `${P}/${over.name}`,
  num: "",
  type: "proc",
  client: "가상시청",
  ...over,
});

const proj = (over: Partial<KnownProject> & { id: string }): KnownProject => ({
  nasPath: null,
  candidatePath: null,
  folderLink: "pending",
  contractNo: null,
  client: "가상시청",
  name: "가상 사업",
  type: "proc",
  status: "run",
  ...over,
});

const payload = (items: ZItem[], at = "2026-12-05T10:00:00Z"): ZPayload => ({ ok: true, at, items });

const run = (projects: KnownProject[], items: ZItem[], lastAt: string | null = null): SyncAction[] => {
  const r = planSync(projects, payload(items), lastAt);
  if (r.skip) throw new Error("unexpected skip");
  return r.actions;
};

describe("planSync", () => {
  it("marker wins over path", () => {
    const a = item({ name: "03. 가상 사업", num: "03" });
    const b = item({ name: "04. 다른 사업", num: "04", vosProjectId: "p1" });
    const actions = run([proj({ id: "p1", folderLink: "linked", nasPath: a.path })], [a, b]);
    const links = actions.filter((x) => x.kind === "link");
    expect(links).toHaveLength(1);
    expect(links[0]).toMatchObject({ projectId: "p1", by: "marker" });
    expect((links[0] as { item: ZItem }).item.path).toBe(b.path);
    expect(actions.find((x) => x.kind === "create")).toMatchObject({ item: { path: a.path } });
  });

  it("copied folder carrying the same marker: original path wins, copy becomes create", () => {
    const orig = item({ name: "03. 가상 사업", num: "03", vosProjectId: "p1" });
    const copy = item({ name: "03. 가상 사업 - 복사본", num: "03", vosProjectId: "p1" });
    const actions = run([proj({ id: "p1", folderLink: "linked", nasPath: orig.path })], [copy, orig]);
    expect(actions.filter((x) => x.kind === "link")).toEqual([{ kind: "link", projectId: "p1", item: orig, by: "marker", changes: [] }]);
    expect(actions.find((x) => x.kind === "create")).toMatchObject({ item: { path: copy.path } });
  });

  it("path match keeps link", () => {
    const a = item({ name: "03. 가상 사업", num: "03" });
    const actions = run([proj({ id: "p1", folderLink: "linked", nasPath: a.path })], [a]);
    expect(actions).toEqual([{ kind: "link", projectId: "p1", item: a, by: "path", changes: [] }]);
  });

  it("renamed folder same parent+num links as moved with change '이름 변경'", () => {
    const old = `${P}/03. 가상 사업`;
    const a = item({ name: "03. 가상 사업 개명", num: "03" });
    const actions = run([proj({ id: "p1", folderLink: "linked", nasPath: old })], [a]);
    expect(actions).toHaveLength(1);
    expect(actions[0]).toMatchObject({ kind: "link", by: "moved", projectId: "p1" });
    expect((actions[0] as { changes: string[] }).changes).toContain("이름 변경");
  });

  it("reports 상태 change", () => {
    const old = `${P}/03. 가상 사업`;
    const a = item({ name: "03. 가상 사업_정산완료(261103)", num: "03", suffix: "정산완료(261103)" });
    const actions = run([proj({ id: "p1", folderLink: "linked", nasPath: old })], [a]);
    expect((actions[0] as { changes: string[] }).changes).toEqual(["상태 정산완료(261103)"]);
  });

  it("reports 위치 이동 when the folder moved to another parent", () => {
    const old = `${P}/03. 가상 사업`;
    const a = item({ name: "03. 가상 사업", num: "03", path: "Z:/02.영업본부/다른시청/03. 가상 사업" });
    const actions = run([proj({ id: "p1", folderLink: "linked", nasPath: old })], [a]);
    expect(actions).toHaveLength(1);
    expect(actions[0]).toMatchObject({ kind: "link", by: "moved" });
    expect((actions[0] as { changes: string[] }).changes).toContain("위치 이동");
  });

  it("two items with the same base name do not move-link", () => {
    const old = `${P}/03. 가상 사업`;
    const a = item({ name: "03. 가상 사업", num: "03", path: "Z:/02.영업본부/갑/03. 가상 사업" });
    const b = item({ name: "04. 가상 사업", num: "04", path: "Z:/02.영업본부/을/04. 가상 사업" });
    const actions = run([proj({ id: "p1", folderLink: "linked", nasPath: old })], [a, b]);
    expect(actions.some((x) => x.kind === "link")).toBe(false);
  });

  it("two projects with the same base name do not move-link", () => {
    const a = item({ name: "03. 가상 사업", num: "03", path: "Z:/02.영업본부/갑/03. 가상 사업" });
    const actions = run(
      [
        proj({ id: "p1", folderLink: "linked", nasPath: `${P}/03. 가상 사업` }),
        proj({ id: "p2", folderLink: "linked", nasPath: `${P}/09. 가상 사업` }),
      ],
      [a],
    );
    expect(actions.some((x) => x.kind === "link")).toBe(false);
  });

  it("cross-parent move does not steal a folder that a pending project should get as candidate", () => {
    const a = item({ name: "01. CCTV 유지보수", num: "01", client: "B시청", path: "Z:/02.영업본부/B시청/01. CCTV 유지보수" });
    const actions = run(
      [
        proj({ id: "p1", folderLink: "linked", client: "A시청", name: "CCTV 유지보수", nasPath: "Z:/02.영업본부/A시청/04. CCTV 유지보수" }),
        proj({ id: "p2", folderLink: "pending", client: "B시청", name: "CCTV 유지보수" }),
      ],
      [a],
    );
    expect(actions.some((x) => x.kind === "link")).toBe(false);
    expect(actions).toContainEqual({ kind: "candidate", projectId: "p2", item: a });
    expect(actions).toContainEqual({ kind: "missing", projectId: "p1" });
  });

  it("candidate project with the same folder stays candidate (no create), twice", () => {
    const a = item({ name: "05. 완전 다른 이름", num: "05" });
    const p = proj({ id: "p1", folderLink: "candidate", candidatePath: a.path.split("/").join("\\") });
    for (let n = 0; n < 2; n++) {
      expect(run([p], [a]).map((x) => x.kind)).toEqual(["candidate"]);
    }
  });

  it("candidate project without its candidate folder joins step 4 like pending", () => {
    const a = item({ name: "05. 가상 사업", num: "05" });
    const actions = run([proj({ id: "p1", folderLink: "candidate", candidatePath: `${P}/없는 폴더` })], [a]);
    expect(actions).toEqual([{ kind: "candidate", projectId: "p1", item: a }]);
  });

  it("NFD name/client still yields candidate", () => {
    const a = item({ name: "05. 가상 사업".normalize("NFD"), num: "05", client: "가상시청".normalize("NFD") });
    const actions = run([proj({ id: "p1", name: "가상 사업" })], [a]);
    expect(actions.map((x) => x.kind)).toEqual(["candidate"]);
  });

  it("empty client+name does not candidate an empty-client item", () => {
    const a = item({ name: "06.", num: "06", client: "" });
    const actions = run([proj({ id: "p1", client: "", name: "" })], [a]);
    expect(actions.map((x) => x.kind)).toEqual(["create"]);
  });

  it("blank or short contractNo does not match", () => {
    const a = item({ name: "07. 다른 사업 AB-1", num: "07", client: "다른곳" });
    expect(run([proj({ id: "p1", contractNo: " " })], [a]).map((x) => x.kind)).toEqual(["create"]);
    expect(run([proj({ id: "p1", contractNo: "AB-1" })], [a]).map((x) => x.kind)).toEqual(["create"]);
    expect(run([proj({ id: "p1", contractNo: " 가상-2026-1 " })], [item({ name: "07. 가상-2026-1", num: "07", client: "다른곳" })]).map((x) => x.kind)).toEqual(["candidate"]);
  });

  it("unparseable at is rejected", () => {
    expect(() => planSync([], payload([item({ name: "07. a", num: "07" })], "garbage"), "2026-12-05T10:00:00Z")).toThrow("invalid at");
  });

  it("contract number match only proposes candidate", () => {
    const a = item({ name: "05. 가상 사업 C-2026-001", num: "05" });
    const actions = run([proj({ id: "p1", contractNo: "C-2026-001" })], [a]);
    expect(actions).toEqual([{ kind: "candidate", projectId: "p1", item: a }]);
  });

  it("999 folder is ignored", () => {
    const a = item({ name: "9990. 제외", num: "9990" });
    const b = item({ name: "03. 가상 사업", num: "03" });
    const actions = run([], [a, b]);
    expect(actions).toEqual([{ kind: "create", item: b }]);
  });

  it("unknown folder → create", () => {
    const a = item({ name: "07. 새 사업", num: "07" });
    expect(run([], [a])).toEqual([{ kind: "create", item: a }]);
  });

  it("same at twice → {skip:true}; older at → {skip:true}", () => {
    const a = item({ name: "07. 새 사업", num: "07" });
    expect(planSync([], payload([a], "2026-12-05T10:00:00Z"), "2026-12-05T10:00:00Z")).toEqual({ skip: true });
    expect(planSync([], payload([a], "2026-12-05T09:00:00Z"), "2026-12-05T10:00:00Z")).toEqual({ skip: true });
    expect(planSync([], payload([a], "2026-12-05T11:00:00Z"), "2026-12-05T10:00:00Z").skip).toBe(false);
  });

  it("missing folder keeps project", () => {
    const a = item({ name: "07. 새 사업", num: "07" });
    const actions = run([proj({ id: "p1", folderLink: "linked", nasPath: `${P}/03. 사라진 사업` })], [a]);
    expect(actions).toContainEqual({ kind: "missing", projectId: "p1" });
    expect(actions).toContainEqual({ kind: "create", item: a });
  });

  it("pending project without folder is not missing", () => {
    const a = item({ name: "07. 새 사업", num: "07" });
    expect(run([proj({ id: "p1" })], [a]).some((x) => x.kind === "missing")).toBe(false);
  });

  it("empty payload is rejected", () => {
    expect(() => planSync([], { ok: true, at: "2026-12-05T10:00:00Z", items: [] }, null)).toThrow("empty payload");
    expect(() => planSync([], { ok: false, at: "2026-12-05T10:00:00Z", items: [item({ name: "x" })] }, null)).toThrow(
      "empty payload",
    );
    // 비어 있는 payload는 skip 판단보다 먼저 거부
    expect(() => planSync([], { ok: true, at: "2020-01-01T00:00:00Z", items: [] }, "2026-01-01T00:00:00Z")).toThrow(
      "empty payload",
    );
  });

  it("path normalization", () => {
    expect(zN("Z:/02.영업본부/A/01. x/")).toBe(zN("z:\\02.영업본부\\a\\01. x"));
    const nfd = "Z:/02.영업본부/A/01. x".normalize("NFD");
    expect(nfd).not.toBe("Z:/02.영업본부/A/01. x");
    expect(zN(nfd)).toBe(zN("z:\\02.영업본부\\a\\01. x"));
  });

  it("path matching works across separators and NFD", () => {
    const a = item({ name: "03. 가상 사업", num: "03" });
    const nasPath = `Z:\\02.영업본부\\가상시청\\03. 가상 사업`.normalize("NFD");
    const actions = run([proj({ id: "p1", folderLink: "linked", nasPath })], [a]);
    expect(actions[0]).toMatchObject({ kind: "link", by: "path", changes: [] });
  });

  it("ambiguous number does not link", () => {
    const a = item({ name: "03. 사업 가", num: "03" });
    const b = item({ name: "03. 사업 나", num: "03" });
    const actions = run([proj({ id: "p1", folderLink: "linked", nasPath: `${P}/03. 옛 이름` })], [a, b]);
    expect(actions.some((x) => x.kind === "link")).toBe(false);
    expect(actions).toContainEqual({ kind: "missing", projectId: "p1" });
    expect(actions.filter((x) => x.kind === "create")).toHaveLength(2);
  });

  it("excluded 999 folder makes a linked project missing, never links", () => {
    const a = item({ name: "9993. 가상 사업", num: "9993", vosProjectId: "p1" });
    const actions = run([proj({ id: "p1", folderLink: "linked", nasPath: `${P}/03. 가상 사업` })], [a, item({ name: "08. 다른", num: "08" })]);
    expect(actions.some((x) => x.kind === "link")).toBe(false);
    expect(actions).toContainEqual({ kind: "missing", projectId: "p1" });
  });

  it("an item is used at most once", () => {
    const a = item({ name: "03. 가상 사업", num: "03", vosProjectId: "p1" });
    const actions = run(
      [proj({ id: "p1", folderLink: "linked", nasPath: a.path }), proj({ id: "p2", folderLink: "linked", nasPath: a.path })],
      [a],
    );
    expect(actions.filter((x) => x.kind === "link")).toHaveLength(1);
    expect(actions).toContainEqual({ kind: "missing", projectId: "p2" });
  });

  it("candidate by client+name key, item not also created", () => {
    const a = item({ name: "05. 가상  사업", num: "05" });
    const actions = run([proj({ id: "p1", name: "가상 사업" })], [a]);
    expect(actions).toEqual([{ kind: "candidate", projectId: "p1", item: a }]);
  });
});

describe("folderState", () => {
  it("suffix _정산완료(261103) → done with all docs", () => {
    const s = folderState(item({ name: "03. 가상 사업_정산완료(261103)", num: "03", suffix: "정산완료(261103)" }));
    expect(s.status).toBe("done");
    expect(s.tag).toBe("정산완료(261103)");
    expect(s.name).toBe("가상 사업");
    expect(s.stage).toBe(5);
    expect(Object.keys(s.docs)).toHaveLength(11);
  });

  it("num 1004 → lead", () => {
    const s = folderState(item({ name: "1004. 영업중 사업", num: "1004" }));
    expect(s.status).toBe("lead");
    expect(s.stage).toBe(0);
  });

  it("subs on proc → stage 2", () => {
    const s = folderState(item({ name: "03. 가상 사업", num: "03", subs: ["01. 분할납품요구서", "06. 출고요청서"] }));
    expect(s.status).toBe("run");
    expect(s.stage).toBe(2);
    expect(s.docs).toEqual({ "0-0": true, "2-2": true });
  });
});

describe("ownerFromSubs (00. 담당자_이름_직책)", () => {
  it("reads name and position", async () => {
    const { ownerFromSubs } = await import("./folderSync");
    expect(ownerFromSubs(["01. 견적서", "00. 담당자_김수민_주임"])).toBe("김수민 주임");
    expect(ownerFromSubs(["00.담당자_김본"])).toBe("김본");
    expect(ownerFromSubs(["01. 견적서"])).toBe("");
    expect(ownerFromSubs(undefined)).toBe("");
  });
});

describe("yearFromPath", () => {
  it("reads the year folder", async () => {
    const { yearFromPath } = await import("./folderSync");
    expect(yearFromPath("Z:\\02.영업본부\\2021년 통신공사\\A. 납품\\네오텍\\01. 견적")).toBe(2021);
    expect(yearFromPath("Z:/02.영업본부/2027년 전기공사/B. 공사/x/01. y")).toBe(2027);
    expect(yearFromPath("Z:\\02.영업본부\\B. 공사\\01. 2026년도 사업")).toBeNull();
  });
});
