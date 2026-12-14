import { describe, expect, it } from "vitest";
import { dday, groupByOrg, matchesQuery, nextItems, parseVisitInput, prefillNextVisit, visitStats, type Visit } from "./visits";

const base: Visit = {
  id: "1",
  region: "경기",
  org: "가상시청",
  dept: "도로과",
  date: "2026-12-01",
  status: "완료",
  react: "○",
  pos: "주무관",
  name: "테스트",
  tel: "",
  email: "",
  memo: "제품 소개",
  next: "견적 보내기\n- 1월 재방문",
  note: "",
  source: "web",
  createdBy: null,
  createdByEmail: null,
  updatedBy: null,
  updatedAt: "2026-12-01T00:00:00.000Z",
};
const v = (o: Partial<Visit>): Visit => ({ ...base, ...o });

describe("parseVisitInput", () => {
  it("requires 기관명", () => {
    expect(parseVisitInput({ org: "  " })).toEqual({ error: "기관명을 적어 주세요." });
  });
  it("rejects unknown region, status, react and bad dates", () => {
    expect("error" in parseVisitInput({ org: "a", region: "평양" })).toBe(true);
    expect("error" in parseVisitInput({ org: "a", status: "보류" })).toBe(true);
    expect("error" in parseVisitInput({ org: "a", react: "?" })).toBe(true);
    expect("error" in parseVisitInput({ org: "a", date: "2026-13-40" })).toBe(true);
  });
  it("defaults status to 완료 and empties to null", () => {
    const r = parseVisitInput({ org: " 가상시청 ", date: "", react: "" });
    expect(r).toMatchObject({ value: { org: "가상시청", status: "완료", date: null, react: null } });
  });
});

describe("helpers", () => {
  it("nextItems splits lines and strips bullets", () => {
    expect(nextItems(base.next)).toEqual(["견적 보내기", "1월 재방문"]);
  });
  it("dday", () => {
    expect(dday("2026-12-11", "2026-12-11")).toBe("D-day");
    expect(dday("2026-12-14", "2026-12-11")).toBe("D-3");
    expect(dday("2026-12-09", "2026-12-11")).toBe("D+2");
  });
  it("matchesQuery needs every word", () => {
    expect(matchesQuery(base, "가상 도로")).toBe(true);
    expect(matchesQuery(base, "가상 전기")).toBe(false);
  });
});

describe("visitStats", () => {
  it("counts like the artifact", () => {
    const s = visitStats(
      [
        v({ id: "a" }),
        v({ id: "b", status: "못만남", react: null, next: "" }),
        v({ id: "c", status: "계획", date: "2026-12-15" }),
        v({ id: "d", status: "계획", date: null }),
        v({ id: "e", status: "확정", date: "2026-12-12" }),
      ],
      "2026-12-11",
    );
    expect(s).toMatchObject({ done: 2, completed: 1, missed: 1, upcoming: 2, nearest: "D-1", followUps: 1, plans: 2, plansDated: 1, confirmed: 1, orgs: 1, doneThisMonth: 2 });
    expect(s.react).toEqual({ "○": 1, "△": 0, "×": 0 });
  });
});

describe("add-only flow", () => {
  it("a new visit to the same org copies who and where, not what was said", () => {
    const p = prefillNextVisit(base, "완료", "2026-12-11");
    expect(p).toMatchObject({ org: "가상시청", region: "경기", dept: "도로과", name: "테스트", status: "완료", date: "2026-12-11", memo: "" });
    expect(p).not.toHaveProperty("id");
  });
  it("a planned follow-up carries the last 다음 할 일 into the prep memo", () => {
    const p = prefillNextVisit(base, "계획", "2026-12-11");
    expect(p.date).toBeNull();
    expect(p.memo).toContain("견적 보내기");
  });
  it("groupByOrg stacks every visit of one org (spaces ignored) and closes it on 계약", () => {
    const gs = groupByOrg(
      [v({ id: "1", date: "2026-11-01" }), v({ id: "2", org: "가상 시청", date: "2026-12-01" }), v({ id: "3", org: "다른군청" }), v({ id: "4", status: "계획", date: "2026-12-20" })],
      [{ region: "경기", orgKey: "다른군청", stage: "계약", note: "", date: "2026-12-10" }],
    );
    expect(gs.map((g) => g.org)).toEqual(["가상 시청", "다른군청"]); // 영업 중이 먼저, 계약은 뒤로
    expect(gs[0].visits.map((x) => x.id)).toEqual(["4", "2", "1"]);
    expect(gs[0]).toMatchObject({ done: 2, lastDone: "2026-12-01", stage: "영업중" });
    expect(gs[0].pendingNext?.id).toBe("4");
    expect(gs[1].stage).toBe("계약");
  });
});
