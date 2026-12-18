// 영업본부 현황판 규칙 (참고본: docs/reference/sales-board-artifact/index.html)

export type ArtifactType = "nap" | "proc" | "cons" | "svc" | "gen";
/** 사업 현황판 위쪽 탭 = 5유형 그대로 (2026-12-15, artifact 「VS 영업본부 현황판」과 같게). */
export type TabKey = ArtifactType;
export type BoardStatus = "run" | "lead" | "done";
export type Stage = { n: string; d: [string, string][] };

export const TYPES: Record<ArtifactType, { n: string; d: string }> = {
  nap: { n: "납품", d: "업체 B2B · A. 납품" },
  proc: { n: "물품", d: "분할납품요구서 · 품목별 납품계" },
  cons: { n: "공사", d: "도급 · 착공 → 준공" },
  svc: { n: "용역", d: "유지보수 · 설계 · 감리" },
  gen: { n: "일반공사", d: "업체 도급 · 관급자재 · ♠. 일반공사" },
};

export const TAB_OF: Record<ArtifactType, TabKey> = {
  nap: "nap",
  proc: "proc",
  cons: "cons",
  svc: "svc",
  gen: "gen",
};

export const TABS: [TabKey, string, string][] = [
  ["cons", "공사", "B. 공사 · 계약서에 「공사」 → 공사 (도급)"],
  ["proc", "물품", "B. 공사 · 분할납품요구서 → 물품 (조달)"],
  ["svc", "용역", "B. 공사 · 용역계약서 → 용역"],
  ["gen", "일반공사", "B. 공사\\♠. 일반공사 → 일반공사 (민간)"],
  ["nap", "납품", "A. 납품 → 납품 (민수 B2B)"],
];

/** 입금 대기: 진행 중이고 세금계산서·대금청구 단계에 있는 사업. */
export const isBillingStage = (type: ArtifactType, status: BoardStatus, stage: number) => {
  const name = stagesOf(type, status)[stage]?.n ?? "";
  return status === "run" && (name.includes("세금계산서") || name.includes("대금청구"));
};

export const STG: Record<ArtifactType, Stage[]> = {
  nap: [
    { n: "견적", d: [["견적서", "01. 견적서"]] },
    { n: "발주", d: [["발주서", "02. 발주서"]] },
    { n: "시안", d: [["시안 확정", "03. 시안"]] },
    { n: "출고요청", d: [["출고요청서", "04. 출고요청서"]] },
    { n: "납품", d: [["거래명세서", "거래명세서"]] },
    { n: "세금계산서", d: [["세금계산서", "세금계산서 (경영지원팀 발행)"]] },
    { n: "입금", d: [["입금 확인", "폴더명 _입금완료(YYMMDD)"]] },
  ],
  proc: [
    { n: "분납서 접수", d: [["분할납품요구서", "01. 분할납품요구서"]] },
    {
      n: "착수계",
      d: [
        ["착수서류 일체", "③ /02-sales-chaksu"],
        ["선급금신청 서류", "02. 선급금신청 서류"],
      ],
    },
    {
      n: "실사 · 출고",
      d: [
        ["현장실사보고서", "02. 현장실사보고서"],
        ["제작도면", "05. 제작도면"],
        ["출고요청서", "06. 출고요청서"],
      ],
    },
    {
      n: "납품계",
      d: [
        ["납품서류 일체", "④ /02-sales-nabpum · 100. 납품계"],
        ["사진대지", "03. 사진대지"],
      ],
    },
    {
      n: "대금청구",
      d: [
        ["대금청구서", "101. 대금청구"],
        ["세금계산서", "경영지원팀"],
      ],
    },
    { n: "정산", d: [["정산서", "200. 정산서"]] },
  ],
  cons: [
    {
      n: "계약",
      d: [
        ["공사계약서", "01. 공사계약서"],
        ["설계서", "03. 설계서"],
      ],
    },
    {
      n: "착공",
      d: [
        ["착공서류", "02. 착공서류"],
        ["현장대리인계", "확인 필요"],
      ],
    },
    {
      n: "시공",
      d: [
        ["작업사진", "06. 작업사진"],
        ["산업안전보건관리비", "07. 산업안전관리비"],
        ["자재검수", "13. 자재검수"],
      ],
    },
    {
      n: "준공계",
      d: [
        ["준공계", "100. 준공계"],
        ["준공도면", "확인 필요"],
      ],
    },
    {
      n: "대금청구",
      d: [
        ["대금청구서", "101. 대금청구"],
        ["세금계산서", "경영지원팀"],
      ],
    },
    { n: "정산", d: [["정산서", "200. 정산서"]] },
  ],
  svc: [
    {
      n: "계약",
      d: [
        ["계약서", "계약서류"],
        ["용역설명서 · 과업지시서", "04. 용역설명서"],
      ],
    },
    { n: "착수", d: [["착수계", "확인 필요"]] },
    {
      n: "수행",
      d: [
        ["유지보수관리카드", "05. 유지보수관리카드"],
        ["IP관리대장", "06. IP관리대장"],
      ],
    },
    { n: "완료보고", d: [["완료보고서", "확인 필요"]] },
    {
      n: "대금청구",
      d: [
        ["대금청구서", "101. 대금청구"],
        ["세금계산서", "경영지원팀"],
      ],
    },
  ],
  gen: [
    {
      n: "견적 · 설계",
      d: [
        ["견적서", "01. 견적서"],
        ["설계서 · 현장조사서", "설계서 / 현장조사서"],
      ],
    },
    {
      n: "계약 · 발주",
      d: [["계약서 · 발주서 · 분할납품요구서", "계약서 / 발주서 / 01. 분할납품요구서"]],
    },
    {
      n: "착수 · 승인",
      d: [
        ["착수계", "02. 착수계"],
        ["자재승인 · 제작도면", "자재승인원 / 제작도면"],
      ],
    },
    {
      n: "납품 · 시공",
      d: [
        ["납품계 · 출고요청서", "100. 납품계 / 출고요청서"],
        ["작업사진 · 사진대지", "작업사진 / 사진대지"],
      ],
    },
    {
      n: "대금청구",
      d: [
        ["준공계 · 청구서류", "준공계 / 청구서류"],
        ["세금계산서", "경영지원팀"],
      ],
    },
    { n: "정산", d: [["정산서", "200. 정산서"]] },
  ],
};

/* 영업 중 = 계약 전 (99xx 폴더: 현장조사 · 설계 · 시안 · 제안 · 견적) */
export const LEAD: Stage[] = [
  {
    n: "영업 중",
    d: [
      ["현장조사서 · 현장실사보고서", "04. 현장조사서"],
      ["설계서 · 설계내역서", "03. 설계서"],
      ["시안 · 제안서", "시안 / 제안서"],
      ["견적서", "견적서"],
    ],
  },
];

type BizType = "delivery" | "procure_delivery" | "construction" | "service";

export function toSchema(t: ArtifactType): { biz_type: BizType; case_code: "2" | null } {
  switch (t) {
    case "nap":
      return { biz_type: "delivery", case_code: null };
    case "proc":
      return { biz_type: "procure_delivery", case_code: null };
    case "cons":
      return { biz_type: "construction", case_code: null };
    case "svc":
      return { biz_type: "service", case_code: null };
    case "gen":
      return { biz_type: "construction", case_code: "2" };
  }
}

export function fromSchema(biz_type: string, case_code: string | null): ArtifactType {
  switch (biz_type) {
    case "delivery":
      return "nap";
    case "procure_delivery":
      return "proc";
    case "service":
      return "svc";
    case "construction":
      return case_code === "2" ? "gen" : "cons";
    default:
      throw new Error(`unknown biz_type: ${biz_type}`);
  }
}

export function stagesOf(type: ArtifactType, status: BoardStatus): Stage[] {
  return status === "lead" ? LEAD : STG[type];
}
