import { describe, expect, it } from "vitest";
import { isScanned, joinItems, parseContract, ymd } from "./bunnap";

const sample = [
  "납품요구서",
  "납품요구번호 : R25TB0000001 납품요구일자 : 2026-03-04",
  "사업명 : 가상시청 CCTV 구축 순번 1",
  "수요기관 : 가상시청 계약자 : (주)테스트전자 대표자 : 가나다",
  "1 카메라 1,000.0 5 2026/4/30",
  "실수요부서 담당자 : 홍길동, 000-0000-0000",
  "하자담보책임기간 : 2년",
].join("\n");

describe("parseContract", () => {
  it("납품요구서 필드를 읽는다", () => {
    const r = parseContract(sample);
    expect(r.cno).toBe("R25TB0000001");
    expect(r.cdate).toBe("2026-03-04");
    expect(r.type).toBe("proc");
    expect(r.client).toBe("가상시청");
    expect(r.contractor).toBe("(주)테스트전자");
    expect(r.name).toBe("가상시청 CCTV 구축");
    expect(r.due).toBe("2026-04-30");
    expect(r.cperson).toBe("홍길동");
    expect(r.cphone).toBe("000-0000-0000");
    expect(r.warranty).toBe("2년");
  });
  it("글자 사이 공백이 있어도 읽는다", () => {
    const r = parseContract(sample.replace("납품요구번호", "납 품 요 구 번 호"));
    expect(r.cno).toBe("R25TB0000001");
  });
  it("공사명 -> cons, 용역명 -> svc", () => {
    expect(parseContract("공사명 : 가상 공사\n계약일자 : 2026.3.4").type).toBe("cons");
    expect(parseContract("용역명 : 가상 용역").type).toBe("svc");
  });
  it("빈 문자열도 던지지 않는다", () => {
    const r = parseContract("");
    expect(r).toMatchObject({ cno: "", cdate: "", name: "", client: "", contractor: "", due: "", warranty: "", type: "" });
  });
});

describe("ymd", () => {
  it("날짜를 정규화한다", () => {
    expect(ymd("2026. 3. 4")).toBe("2026-03-04");
    expect(ymd("")).toBe("");
  });
});

describe("isScanned", () => {
  it("공백뿐이면 스캔본", () => {
    expect(isScanned("  \n ")).toBe(true);
    expect(isScanned("가".repeat(20))).toBe(false);
  });
});

describe("joinItems", () => {
  const it_ = (str: string, x: number, y: number, width = 10) => ({ str, transform: [10, 0, 0, 10, x, y], width });
  it("y가 크게 바뀌면 줄바꿈, x 간격이 크면 공백", () => {
    expect(joinItems([it_("가", 0, 100), it_("나", 50, 100), it_("다", 60, 80)])).toBe("가 나\n다");
  });
  it("붙어 있으면 그대로 잇는다", () => {
    expect(joinItems([it_("가", 0, 100), it_("나", 10, 100)])).toBe("가나");
  });
});
