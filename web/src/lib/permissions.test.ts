import { describe, expect, it } from "vitest";
import { canWriteSales } from "./permissions";

describe("canWriteSales", () => {
  it("allows admin", () => {
    expect(canWriteSales({ role: "admin", teamId: null })).toBe(true);
  });

  it("allows 영업본부", () => {
    expect(canWriteSales({ role: "leader", teamId: "sales" })).toBe(true);
    expect(canWriteSales({ role: "member", teamId: "sales" })).toBe(true);
  });

  it("allows sub-teams of 영업본부", () => {
    expect(canWriteSales({ role: "member", teamId: "pr" })).toBe(true);
    expect(canWriteSales({ role: "member", teamId: "tech-sales" })).toBe(true);
    expect(canWriteSales({ role: "leader", teamId: "sales-planning" })).toBe(true);
  });

  it("denies other teams", () => {
    expect(canWriteSales({ role: "member", teamId: "production" })).toBe(false);
    expect(canWriteSales({ role: "leader", teamId: "production" })).toBe(false);
  });

  it("denies a member without a team", () => {
    expect(canWriteSales({ role: "member", teamId: null })).toBe(false);
  });
});
