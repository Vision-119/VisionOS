import { describe, expect, it } from "vitest";
import { visionFolderHref } from "./folderLink";

describe("visionFolderHref", () => {
  it("drops the drive and escapes Korean, space, # and ?", () => {
    expect(visionFolderHref("X:\\영업\\1차 #2?")).toBe("visionfolder:%5C%EC%98%81%EC%97%85%5C1%EC%B0%A8%20%232%3F");
  });
  it("leaves no raw # or ?", () => {
    expect(visionFolderHref("Z:\\a#b?c")).toBe("visionfolder:%5Ca%23b%3Fc");
  });
});
