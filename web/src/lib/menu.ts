import type { User } from "../types";
import { deptHref, getTeam } from "./org";

// Single source for the app's navigation: sidebar, top tabs, department pages, 공유용 settings,
// 메뉴 트리 and 메뉴 점검 all read from here. Add a screen to a department → it appears everywhere.
// Safe to import from client components (no server-only code).

export type IconName =
  | "home" | "inbox" | "chart" | "calendar" | "box" | "layers" | "share" | "tree" | "flow" | "org" | "check"
  | "search" | "bell" | "moon" | "sun" | "menu" | "close" | "chevron" | "briefcase" | "doc" | "truck" | "gov"
  | "handshake" | "package" | "wrench" | "camera" | "clipboard" | "history" | "palette" | "hash" | "rule"
  | "book" | "mail" | "users" | "wallet" | "receipt" | "coin" | "alarm" | "id" | "flask" | "plug" | "badge"
  | "target" | "shield" | "key" | "server" | "template" | "undo" | "log" | "eye" | "lock" | "panel" | "phone";

export type Screen = {
  /** URL segment under the department ("" = the department's main page). */
  key: string;
  label: string;
  icon: IconName;
  /** What the screen will do — shown on placeholder pages and in 메뉴 트리. */
  features?: string[];
  /** Can the 팀장 share it read-only with other departments? Off for sensitive screens. */
  shareable?: boolean;
  /** True when a real page exists (not the generic placeholder). */
  built?: boolean;
};

export type NavLink = { href: string; label: string; icon: IconName; adminOnly?: boolean };

/** Top of the sidebar — same for everyone. */
export const COMMON_TOP: NavLink[] = [
  { href: "/", label: "홈", icon: "home" },
  { href: "/requests", label: "요청함", icon: "inbox" },
  { href: "/schedule", label: "일정", icon: "calendar" },
];

/** 관리자 sees 전사 현황 in place of 일정 (everyone else sees 일정). */
const OVERVIEW: NavLink = { href: "/overview", label: "전사 현황", icon: "chart" };

export const topLinks = (isAdmin: boolean): NavLink[] =>
  isAdmin ? COMMON_TOP.map((l) => (l.href === "/schedule" ? OVERVIEW : l)) : COMMON_TOP;

/** Bottom of the sidebar — same for everyone, except `adminOnly` items (관리자 only). */
export const COMMON_BOTTOM: NavLink[] = [
  { href: "/menu-tree", label: "메뉴 트리", icon: "tree" },
  { href: "/flow", label: "업무 흐름도", icon: "flow" },
  { href: "/org", label: "조직도", icon: "org" },
  { href: "/contacts", label: "비상연락망", icon: "phone" },
  { href: "/menu-check", label: "메뉴 점검", icon: "check", adminOnly: true },
];

export const bottomLinks = (isAdmin: boolean) => COMMON_BOTTOM.filter((l) => isAdmin || !l.adminOnly);

/** The 공유용 page every department has (팀장 · 관리자 choose what to share, and with whom). */
export const SHARE_KEY = "share";

export const DEPT_SCREENS: Record<string, Screen[]> = {
  executive: [
    { key: "", label: "임원 보고", icon: "chart", features: ["단계(창고)별 건수·지연", "매출", "주간 요약"] },
  ],
  management: [
    { key: "", label: "구매·발주대장", icon: "receipt", features: ["발주 등록", "발주대장", "거래처별 이력"], shareable: true },
    { key: "invoices", label: "계산서 요청", icon: "doc", features: ["매출·매입 계산서 요청", "발행 현황"], shareable: true },
    { key: "payments", label: "입금 확인", icon: "coin", features: ["입금·출금 내역", "미수금"] },
    { key: "expiry", label: "인증·계약 만료", icon: "alarm", features: ["인증 만료", "계약 만료", "만료 알림"], shareable: true },
    { key: "hr", label: "인사", icon: "id", features: ["연차", "출장", "인사 기록"] },
  ],
  sales: [
    // 2026-12-15: 첫 화면 = 영업팀 현황(대시보드), 사업 현황판은 /sales/projects (위쪽 탭 = 5유형).
    { key: "", label: "영업팀 현황", icon: "chart", features: ["진행 중 사업 · 분류별(5유형) · 입금 대기", "담당자 현황"], shareable: true, built: true },
    { key: "projects", label: "사업 현황판", icon: "briefcase", features: ["공사 · 물품 · 용역 · 일반공사 · 납품 탭", "단계별 진행 · 담당자 · 검색"], shareable: true, built: true },
    { key: "projects/new", label: "새 사업 등록", icon: "doc", features: ["분납서 자동 채우기", "폴더 대기 등록"], built: true },
    { key: "documents", label: "서류 생성", icon: "clipboard", features: ["착수계", "출고요청서", "납품계", "준공계", "대금청구 세트"] },
    { key: "calendar", label: "납기·출고 캘린더", icon: "truck", features: ["납기", "출고"], shareable: true },
    // 공공 API 중 「이미 우리 것」(우리 사업자번호 납품요구·우리 품목 계약)은 여기, 새 사업 찾기용은 영업분석 (2026-12-15).
    { key: "procurement", label: "나라장터", icon: "gov", features: ["납품요구 수신함", "납품요구 자동 감지 (API) → 사업 등록 초안", "MAS/식별번호", "우리 품목 계약·인증 만료 알림 (API)"], shareable: true },
    { key: "clients", label: "거래처", icon: "handshake", features: ["발주처", "수요기관", "협력업체", "구매 이력"] },
    { key: "materials", label: "자재 발주·입고", icon: "package", features: ["발주", "입고"], shareable: true },
  ],
  "tech-sales": [
    { key: "", label: "유지보수 요청", icon: "wrench", features: ["요청 접수", "처리 현황"], shareable: true },
    { key: "field", label: "현장 작업", icon: "camera", features: ["사진 업로드", "사진대지 자동 생성"] },
    { key: "reports", label: "점검보고서", icon: "clipboard", features: ["보고서 작성"] },
    { key: "history", label: "AS 이력", icon: "history", features: ["현장 이력", "장비 이력"], shareable: true },
  ],
  "sales-planning": [
    // 흐름 (2026-12-15): 자료(기사 목록·공공 API·예산안 …) → 영업분석(보고 갈지 결정) → 영업보고(방문·기록).
    // 계약되면 영업팀(사업 현황판)이 수행. 사람이 보는 건 영업분석이고, 자료는 그 근거로만 펼쳐 본다.
    { key: "", label: "영업 현황판", icon: "target", features: ["자료 → 영업분석 → 영업보고 흐름 요약", "새 분석 대상", "다가오는 방문"], shareable: true, built: true },
    { key: "analysis", label: "영업분석", icon: "chart", features: ["지자체별 영업 대상 (A·B·C 우선순위)", "근거 자료 펼쳐 보기: 기사 · 공공 API(입찰공고·사전규격·발주계획·전 업체 납품) · 예산안", "「방문하기」→ 영업보고에 계획으로 추가 / 「보류」", "자료 수집 로그"], shareable: true },
    { key: "report", label: "영업보고", icon: "clipboard", features: ["방문 기록·계획", "기관별 영업 단계 (영업중·계약·중단)"], shareable: true, built: true },
  ],
  pr: [
    { key: "", label: "시안 요청함", icon: "palette", features: ["시안 요청", "진행 현황"], shareable: true },
    { key: "confirmed", label: "확정 시안", icon: "check", features: ["확정된 시안", "관리번호"], shareable: true },
    { key: "numbers", label: "관리번호 이력", icon: "hash", features: ["관리번호 조회"] },
    { key: "rules", label: "지자체 디자인 규칙", icon: "rule", features: ["지자체별 규칙"], shareable: true },
    { key: "catalog", label: "카탈로그·자료실", icon: "book", features: ["카탈로그", "자료실"], shareable: true },
    { key: "contacts", label: "이메일·담당자", icon: "users", built: true },
    { key: "mail", label: "메일 발송", icon: "mail", built: true },
  ],
  production: [
    { key: "", label: "받은 요청·재고", icon: "box", features: ["받은 요청 (사업·샘플·AS 부품·인쇄)", "자재 재고 경고", "납기 기준 출고 캘린더"] },
    { key: "calendar", label: "출고 캘린더", icon: "calendar", features: ["납기 기준 출고 일정", "출고 완료 표시"], shareable: true },
    { key: "bom", label: "BOM", icon: "layers", features: ["제품별 BOM", "자재 소요량"], shareable: true },
    { key: "inspection", label: "출하검사", icon: "badge", features: ["출하성적서", "검사 기록"], shareable: true },
  ],
  rnd: [
    { key: "", label: "제품 DB", icon: "flask", features: ["제품 사양 편집", "조달식별번호"] },
    { key: "products", label: "제품 목록", icon: "box", features: ["제품 목록", "사양", "카탈로그 (조회)"], shareable: true },
    { key: "integration", label: "연동 개발 요청", icon: "plug", features: ["요청 접수 (Jira)", "진행 현황"] },
    { key: "certs", label: "MAS·직생 만료", icon: "alarm", features: ["MAS 만료", "직접생산확인 만료", "인증"], shareable: true },
  ],
};

/** Admin console (관리자 모드) menu. */
export const ADMIN_LINKS: NavLink[] = [
  { href: "/admin", label: "팀 현황", icon: "chart" },
  { href: "/admin/users", label: "사용자 관리", icon: "users" },
  { href: "/admin/products", label: "제품 관리", icon: "box" },
];

/** Department label colour (컬러 시스템 · 부서 라벨). Always paired with dark text (text-gray-900). */
export const TEAM_DOT: Record<string, string> = {
  executive: "bg-dept-executive",
  management: "bg-dept-management",
  sales: "bg-dept-sales",
  "tech-sales": "bg-dept-tech-sales",
  "sales-planning": "bg-dept-sales", // 영업본부 계열 (컬러 시스템에 따로 없음)
  pr: "bg-dept-pr",
  production: "bg-dept-production",
  rnd: "bg-dept-rnd",
};

export const screensOf = (teamId: string) => DEPT_SCREENS[teamId] ?? [];

export const findScreen = (teamId: string, key: string) => screensOf(teamId).find((s) => s.key === key);

export const screenHref = (teamId: string, key: string) => (key ? `${deptHref(teamId)}/${key}` : deptHref(teamId));

export const shareHref = (teamId: string) => screenHref(teamId, SHARE_KEY);

/** Read-only view of another department's screen. */
export const sharedViewHref = (teamId: string, key: string) => `/shared/${teamId}/${key || "main"}`;

export const teamName = (teamId: string) => getTeam(teamId)?.name ?? teamId;

/** The user's own department(s): a sub-team member also belongs to its division (홍보팀 → 영업본부). */
export function homeDeptIds(user: Pick<User, "teamId">) {
  const team = getTeam(user.teamId);
  if (!team) return [];
  return team.parentId ? [team.parentId, team.id] : [team.id];
}

/** generateStaticParams for a department's [screen] route: every sub-screen plus 공유용. */
export const screenParams = (teamId: string) => [
  ...screensOf(teamId).filter((s) => s.key && !s.built).map((s) => ({ screen: s.key })),
  { screen: SHARE_KEY },
];
