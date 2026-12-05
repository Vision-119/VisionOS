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

  it("reports 상태 and 위치 이동 changes", () => {
    const old = `${P}/03. 가상 사업`;
    const a = item({ name: "03. 가상 사업_정산완료(261103)", num: "03", suffix: "정산완료(261103)", path: `${P}/03. 가상 사업_정산완료(261103)` });
    const actions = run([proj({ id: "p1", folderLink: "linked", nasPath: old })], [a]);
    expect((actions[0] as { changes: string[] }).changes).toEqual(["상태 정산완료(261103)"]);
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
    expect(actions[0]).toMatchObject({ kind: "link", by: "path" });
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
