// 홈 화면 예시 데이터 — 일정·메일·공지·바로가기. 실제 연결(Google 캘린더·Microsoft 365 메일·전사 게시판)이
// 생기면 이 파일을 지우고 그 데이터를 넘긴다. 화면에는 모두 「예시」 표시가 붙는다. 실제 사람·사업 이름은 쓰지 않는다.

/** 오늘(YYYY-MM-DD)에서 며칠 뒤의 날짜. */
export function addDays(ymd: string, days: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + days));
  return t.toISOString().slice(0, 10);
}

export type HomeEvent = { date: string; title: string; time?: string; tag: string };

/** 오늘을 기준으로 앞뒤에 흩어진 예시 일정. */
export function sampleEvents(todayYmd: string): HomeEvent[] {
  const at = (n: number) => addDays(todayYmd, n);
  return [
    { date: at(-7), title: "주간 회의", time: "09:30", tag: "회의" },
    { date: at(-6), title: "견적서 검토", tag: "업무" },
    { date: at(-2), title: "가상시청 현장 방문", time: "14:00", tag: "외근" },
    { date: at(0), title: "규격서 초안 만들기", tag: "업무" },
    { date: at(0), title: "주간 업무 보고", time: "16:00", tag: "회의" },
    { date: at(1), title: "테스트 사업 착수계 제출", tag: "업무" },
    { date: at(2), title: "샘플 제품 출고", time: "10:00", tag: "업무" },
    { date: at(5), title: "월간 회의", time: "09:30", tag: "회의" },
    { date: at(9), title: "교육 (사내)", time: "13:00", tag: "교육" },
  ];
}

export type HomeMail = { from: string; subject: string; time: string; unread: boolean };

export const SAMPLE_MAILS: HomeMail[] = [
  { from: "가상시청 담당자", subject: "납품 일정 확인 요청드립니다", time: "09:12", unread: true },
  { from: "(주)테스트전자", subject: "견적서 송부 (샘플 품목 3종)", time: "08:47", unread: true },
  { from: "경영지원팀", subject: "12월 법인카드 정산 안내", time: "어제", unread: false },
  { from: "조달청 알림", subject: "[알림] 계약 진행 상황이 변경되었습니다", time: "어제", unread: false },
];

export type NoticeKind = "공지" | "알림";
export type HomeNotice = { kind: NoticeKind; title: string; author: string; date: string; pinned?: boolean };

export const SAMPLE_NOTICES: HomeNotice[] = [
  { kind: "공지", title: "매주 금요일 전 직원 청소 지침 시행 안내", author: "경영지원팀", date: "2026-11-10", pinned: true },
  { kind: "알림", title: "연차휴가 사용 촉진 안내", author: "경영지원팀", date: "2026-09-03" },
  { kind: "공지", title: "기안 작성 매뉴얼 안내 (지급·구매 / 연차)", author: "경영지원팀", date: "2026-08-14", pinned: true },
  { kind: "알림", title: "국민연금 보험료 고지금액 변경 안내", author: "경영지원팀", date: "2026-07-22" },
  { kind: "공지", title: "결재 기안 양식 변경 안내", author: "경영지원팀", date: "2026-07-21" },
];

/** 검색창에서 바로 실행할 수 있는 일. href 가 있으면 화면으로, prompt 가 있으면 Claude 용 문장을 복사. */
export type QuickAction = {
  label: string;
  keywords: string;
  href?: string;
  prompt?: string;
  /** PC 프로그램 (예: vsfind:// → 서버 자료 검색기). 누르면 검색어를 받는 팝업이 열린다. */
  app?: string;
  icon: "doc" | "briefcase" | "inbox" | "calendar" | "mail" | "org" | "clipboard" | "receipt" | "truck" | "search";
};

/** 서버 자료 검색기 등록 파일 위치 (Z: 서버). 링크가 안 열리는 PC 에 안내한다. */
export const SERVER_SEARCH_SETUP =
  "Z:\\04.기업부설연구소\\Visionable\\08. AI 자동화\\R. 비전 루틴\\서버색인\\서버검색기\\vsfind_register.bat";

/**
 * 팀 → 회사 서버(Z:) 맨 위 부서 폴더. 서버 검색기를 처음 열 때 이 폴더에서 시작한다.
 * 없는 팀(임원실 등)은 검색기 기본값을 쓴다. 폴더 이름이 바뀌면 여기만 고친다.
 */
const SERVER_DEPT_FOLDER: Record<string, string> = {
  management: "00.경영지원팀",
  sales: "02.영업본부",
  "sales-planning": "02.영업본부",
  pr: "03.홍보팀",
  rnd: "04.기업부설연구소",
  production: "05.생산팀",
  "tech-sales": "06.기술영업팀",
};

export const serverFolderFor = (teamId: string | null | undefined) => (teamId ? SERVER_DEPT_FOLDER[teamId] : undefined);

export const QUICK_ACTIONS: QuickAction[] = [
  { label: "새 사업 등록", keywords: "사업 프로젝트 등록 분납서", href: "/sales/projects/new", icon: "briefcase" },
  { label: "사업 현황판", keywords: "현황판 영업 사업 목록", href: "/sales", icon: "clipboard" },
  { label: "서버 검색", keywords: "서버 검색 자료 파일 폴더 NAS Z 드라이브 검색기", app: "vsfind://open", icon: "search" },
  { label: "요청 보내기", keywords: "요청 부탁 요청함", href: "/requests", icon: "inbox" },
  { label: "일정", keywords: "캘린더 일정 스케줄", href: "/schedule", icon: "calendar" },
  { label: "조직도", keywords: "조직 부서 사람", href: "/org", icon: "org" },
  { label: "견적서 만들기", keywords: "견적 견적서 거래명세표", prompt: "견적서 만들어 줘", icon: "receipt" },
  { label: "착수계 만들기", keywords: "착수 착수계 착공 분합서", prompt: "착수계 만들어 줘", icon: "doc" },
  { label: "납품계 만들기", keywords: "납품 납품계 분합서", prompt: "납품계 만들어 줘", icon: "truck" },
  { label: "준공계 만들기", keywords: "준공 준공계 준공서류", prompt: "준공계 만들어 줘", icon: "doc" },
  { label: "청구서류 만들기", keywords: "청구 대금 준공금", prompt: "청구서류 만들어 줘", icon: "receipt" },
  { label: "일일업무보고", keywords: "업무일지 일일 보고", prompt: "오늘 업무일지 써 줘", icon: "mail" },
];
