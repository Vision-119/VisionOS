import { describe, expect, it } from "vitest";
import { serverSearchUrl } from "../app/(main)/(shared)/_components/home/ServerSearchDialog";
import { serverFolderFor } from "./homeSample";
import { visionFolderHref } from "./sales/folderLink";

describe("서버 검색 링크", () => {
  it("팀 → Z: 부서 폴더", () => {
    expect(serverFolderFor("production")).toBe("05.생산팀");
    expect(serverFolderFor("sales-planning")).toBe("02.영업본부");
    expect(serverFolderFor("tech-sales")).toBe("06.기술영업팀");
    expect(serverFolderFor("executive")).toBeUndefined();
    expect(serverFolderFor(null)).toBeUndefined();
  });

  it("검색어·부서 폴더를 링크에 담는다 (띄어쓰기는 %20)", () => {
    expect(serverSearchUrl("안성천 현장실사", "05.생산팀")).toBe(
      "vsfind://search?q=%EC%95%88%EC%84%B1%EC%B2%9C%20%ED%98%84%EC%9E%A5%EC%8B%A4%EC%82%AC&dept=05.%EC%83%9D%EC%82%B0%ED%8C%80",
    );
    expect(serverSearchUrl("  ", "05.생산팀")).toBe("vsfind://search?dept=05.%EC%83%9D%EC%82%B0%ED%8C%80");
    expect(serverSearchUrl("", undefined)).toBe("vsfind://open");
  });

  it("검색기 버튼: 행의 상위 폴더를 path로 넘긴다", () => {
    const url = serverSearchUrl("평택시청 46", "02.영업본부", "Z:\\02.영업본부\\■영업관리");
    const p = new URL(url.replace("vsfind://", "http://x/")).searchParams;
    expect(p.get("q")).toBe("평택시청 46");
    expect(p.get("path")).toBe("Z:\\02.영업본부\\■영업관리");
    expect(p.get("dept")).toBe("02.영업본부");
    expect(url).not.toContain("+");
  });

  it("열기 버튼: 드라이브·앞 역슬래시 없이 visionfolder 링크", () => {
    const href = visionFolderHref("\\02.영업본부\\■영업관리\\998. 2024년 실적신고(조달)");
    expect(href.startsWith("visionfolder:02.")).toBe(true);
    expect(decodeURI(href)).toBe("visionfolder:02.영업본부\\■영업관리\\998. 2024년 실적신고(조달)");
  });

  it("검색어는 200자까지", () => {
    const url = serverSearchUrl("가".repeat(300));
    expect(decodeURIComponent(url.split("q=")[1])).toHaveLength(200);
  });
});
