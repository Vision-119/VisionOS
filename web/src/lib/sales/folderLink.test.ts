import { describe, expect, it } from "vitest";
import { visionFolderHref } from "./folderLink";

describe("visionFolderHref", () => {
  it("drops the drive and escapes Korean, space, # and ?", () => {
    expect(visionFolderHref("X:\\영업\\1차 #2?")).toBe("visionfolder:%EC%98%81%EC%97%85%5C1%EC%B0%A8%20%232%3F");
  });
  it("leaves no raw # or ?", () => {
    expect(visionFolderHref("Z:\\a#b?c")).toBe("visionfolder:a%23b%3Fc");
  });
  // visionfolder.vbs (영업관리보드 도우미) 는 '\' 로 시작하는 경로를 거부한다 → 드라이브 없는 NAS 경로도 앞 '\' 를 뗀다.
  it("never starts with a backslash (drive-less NAS paths too)", () => {
    expect(visionFolderHref("\\02.영업본부\\a")).toBe("visionfolder:02.%EC%98%81%EC%97%85%EB%B3%B8%EB%B6%80%5Ca");
    expect(visionFolderHref("Z:\\\\02\\a")).toBe("visionfolder:02%5Ca");
  });
});
