import { describe, expect, it } from "vitest";
import {
  LEAD,
  STG,
  TAB_OF,
  TYPES,
  fromSchema,
  stagesOf,
  toSchema,
  type ArtifactType,
} from "./rules";

describe("sales rules", () => {
  it("maps gen to construction with case_code 2", () => {
    expect(toSchema("gen")).toEqual({ biz_type: "construction", case_code: "2" });
  });

  it("maps nap to delivery", () => {
    expect(toSchema("nap").biz_type).toBe("delivery");
  });

  it("reads construction by case_code", () => {
    expect(fromSchema("construction", "2")).toBe("gen");
    expect(fromSchema("construction", null)).toBe("cons");
  });

  it("round-trips every type", () => {
    for (const t of Object.keys(TYPES) as ArtifactType[]) {
      const s = toSchema(t);
      expect(fromSchema(s.biz_type, s.case_code)).toBe(t);
    }
  });

  it("keeps the stage tables", () => {
    expect(STG.proc.length).toBe(6);
    expect(STG.nap[0].n).toBe("견적");
  });

  it("groups cons under the gong tab", () => {
    expect(TAB_OF.cons).toBe("gong");
  });

  it("uses LEAD stages for lead status", () => {
    expect(stagesOf("nap", "lead")).toBe(LEAD);
    expect(stagesOf("nap", "run")).toBe(STG.nap);
  });
});
