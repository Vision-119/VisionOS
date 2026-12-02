// 예시 데이터 for 홈 until the API exists. Everything here is shown with an "예시" marker.
// Delete this file (and its uses in app/(main)/(shared)/page.tsx) when real projects/requests arrive.

import type { Status } from "../components/ui";

/** 사업 단계 (단계 램프). Index = how far along the project is. */
export const STAGES = ["계약", "생산", "출하", "설치", "검수", "준공", "대금 청구", "완료"] as const;

export type SampleProject = {
  code: string;
  name: string;
  client: string;
  stage: number;
  status: Status;
  /** Days from today until the next deadline (negative = overdue). */
  dueIn: number;
  /** Departments involved; the first one owns the current stage. */
  teams: string[];
  /** Waiting on the viewer's department right now. */
  waitingOn: string;
};

export type SampleRequest = {
  code: string;
  title: string;
  from: string;
  to: string;
  status: Status;
  dueIn: number;
};

export const SAMPLE_PROJECTS: SampleProject[] = [
  { code: "P-2611", name: "평택시 스마트 보안등 분할납품", client: "평택시청", stage: 4, status: "late", dueIn: -2, teams: ["sales", "production"], waitingOn: "production" },
  { code: "P-2614", name: "평택시 보안등 2차 출고 (VS 보안등 40대)", client: "평택시청", stage: 2, status: "progress", dueIn: 3, teams: ["production", "sales"], waitingOn: "production" },
  { code: "P-2620", name: "신규 투광등 샘플 3EA (인증 시험용)", client: "기업부설연구소", stage: 1, status: "accepted", dueIn: 5, teams: ["rnd", "production"], waitingOn: "production" },
  { code: "P-2602", name: "화성시 CCTV 통합관제 증설", client: "화성시청", stage: 3, status: "progress", dueIn: 9, teams: ["tech-sales", "sales"], waitingOn: "tech-sales" },
  { code: "P-2598", name: "오산시 비상벨 교체 공사", client: "오산시청", stage: 6, status: "progress", dueIn: 12, teams: ["management", "sales"], waitingOn: "management" },
  { code: "P-2633", name: "안성시 안내판 디자인 시안", client: "안성시청", stage: 0, status: "request", dueIn: 14, teams: ["pr", "sales"], waitingOn: "pr" },
];

export const SAMPLE_REQUESTS: SampleRequest[] = [
  { code: "R-31", title: "평택시 보안등 2차 출고 (VS 보안등 40대)", from: "sales", to: "production", status: "progress", dueIn: 0 },
  { code: "R-39", title: "신규 투광등 샘플 3EA (인증 시험용)", from: "rnd", to: "production", status: "accepted", dueIn: -3 },
  { code: "R-37", title: "비상벨 스피커 교체 부품 2EA", from: "tech-sales", to: "production", status: "request", dueIn: -6 },
  { code: "R-50", title: "평택시 안내판 인쇄 시안 4면", from: "pr", to: "production", status: "request", dueIn: -1 },
  { code: "R-44", title: "화성시 관제센터 현장 사진대지", from: "sales", to: "tech-sales", status: "accepted", dueIn: 2 },
  { code: "R-46", title: "오산시 비상벨 세금계산서 발행", from: "sales", to: "management", status: "request", dueIn: 1 },
  { code: "R-52", title: "안성시 안내판 지자체 규칙 확인", from: "sales", to: "pr", status: "request", dueIn: 4 },
];

/** Projects that involve any of these departments (all of them for team-less admins). */
export const projectsFor = (teamIds: string[]) =>
  teamIds.length ? SAMPLE_PROJECTS.filter((p) => p.teams.some((t) => teamIds.includes(t))) : SAMPLE_PROJECTS;

/** Requests addressed to any of these departments (all of them for team-less admins). */
export const requestsFor = (teamIds: string[]) =>
  teamIds.length ? SAMPLE_REQUESTS.filter((r) => teamIds.includes(r.to)) : SAMPLE_REQUESTS;
