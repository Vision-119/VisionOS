import { describe, expect, it } from "vitest";
import type { User } from "../types";
import { canOpenTeamPages, canViewTeam, canWriteSales } from "./permissions";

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

describe("영업본부: every team opens all four departments, writes only its own", () => {
  const u = (teamId: string, role: User["role"] = "member") => ({ id: "x", name: "x", title: "", ext: "", email: "x@x", role, teamId }) as User;
  const SALES = ["tech-sales", "sales-planning", "pr"];

  it("lets anyone in 영업본부 (the division or a sub-team) open every sub-team's pages", () => {
    for (const mine of ["sales", ...SALES]) for (const team of SALES) expect(canOpenTeamPages(u(mine), team)).toBe(true);
  });

  it("keeps writing to the own team (canViewTeam) and keeps other divisions out", () => {
    expect(canViewTeam(u("pr"), "tech-sales")).toBe(false);
    expect(canViewTeam(u("pr"), "pr")).toBe(true);
    expect(canOpenTeamPages(u("management"), "pr")).toBe(false);
    expect(canOpenTeamPages(u("production"), "tech-sales")).toBe(false);
  });
});
