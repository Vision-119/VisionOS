import { describe, expect, it } from "vitest";
import { screenHref } from "./menu";
import { deptHref } from "./org";

describe("deptHref", () => {
  it("영업본부 sub-teams use their URL slug", () => {
    expect(deptHref("sales")).toBe("/sales");
    expect(deptHref("pr")).toBe("/sales/pr");
    expect(deptHref("tech-sales")).toBe("/sales/tech-sales");
    expect(deptHref("sales-planning")).toBe("/sales/planning");
  });

  it("top-level teams use their id", () => {
    expect(deptHref("production")).toBe("/production");
  });

  it("screen links follow the slug", () => {
    expect(screenHref("tech-sales", "field")).toBe("/sales/tech-sales/field");
    expect(screenHref("sales-planning", "")).toBe("/sales/planning");
  });
});
