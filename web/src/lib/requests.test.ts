import { describe, expect, it } from "vitest";
import { canMove, receivingTeams, sideOf } from "./requests";
import type { User } from "../types";

const u = (teamId: string | null, role: User["role"]): User => ({ id: "u1", name: "가", title: "", email: "a@example.test", ext: "", role, teamId });

describe("receivingTeams — same people a new request notifies", () => {
  it("a sub-team member receives only their own team's requests", () => {
    expect(receivingTeams(u("tech-sales", "member"))).toEqual(["tech-sales"]);
  });
  it("a sub-team 팀장 also receives requests to the division above", () => {
    expect(receivingTeams(u("tech-sales", "leader"))).toEqual(["tech-sales", "sales"]);
  });
  it("the division's own staff receive its requests", () => {
    expect(receivingTeams(u("sales", "member"))).toEqual(["sales"]);
  });
  it("no team, no requests", () => {
    expect(receivingTeams(u(null, "member"))).toEqual([]);
  });
});

describe("sideOf / canMove", () => {
  const toSales = { toTeam: "sales", requesterId: "someone-else" };
  it("a sub-team member cannot accept or reject a request to the division", () => {
    const side = sideOf(u("tech-sales", "member"), "u1", toSales);
    expect(side.receiver).toBe(false);
    expect(canMove("requested", "accepted", side)).toBe(false);
  });
  it("a sub-team 팀장 can", () => {
    expect(canMove("requested", "accepted", sideOf(u("tech-sales", "leader"), "u1", toSales))).toBe(true);
  });
  it("the requester can cancel before work starts, not after", () => {
    const side = sideOf(u("pr", "member"), "u1", { toTeam: "sales", requesterId: "u1" });
    expect(canMove("requested", "cancelled", side)).toBe(true);
    expect(canMove("in_progress", "cancelled", side)).toBe(false);
  });
});
