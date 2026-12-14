// 요청함 규칙 — 상태 이름, 누가 어떤 상태로 바꿀 수 있는지. DB 를 모르는 순수 함수만 둔다.
// 저장은 lib/repo/requests.ts, 화면은 app/(main)/(shared)/requests.
import type { Status } from "../components/ui";
import { getTeam } from "./org";
import { isAdmin } from "./permissions";
import type { User } from "../types";

export const REQUEST_STATUSES = ["requested", "accepted", "in_progress", "done", "delayed", "cancelled"] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];

export const OPEN_STATUSES: RequestStatus[] = ["requested", "accepted", "in_progress", "delayed"];
export const isOpen = (s: RequestStatus) => OPEN_STATUSES.includes(s);

export const STATUS_LABEL: Record<RequestStatus, string> = {
  requested: "요청",
  accepted: "접수",
  in_progress: "진행",
  done: "완료",
  delayed: "지연",
  cancelled: "닫힘",
};

/** Badge colour for a request: open past its due date shows as 지연 (red). cancelled has no badge colour of its own. */
export function badgeStatus(s: RequestStatus, overdue: boolean): Status | null {
  if (s === "cancelled") return null;
  if (s === "delayed" || (overdue && isOpen(s))) return "late";
  return ({ requested: "request", accepted: "accepted", in_progress: "progress", done: "done" } as const)[s];
}

/** Which side of a request the user is on. A request can have both (보낸 사람이 받는 부서에도 있을 때). */
export type RequestSide = { receiver: boolean; requester: boolean };

/**
 * The departments whose requests this user receives — the same people a new request notifies
 * (lib/repo/requests.ts receiversOf): their own team, and, for a 팀장, the division above it
 * (a request to 영업본부 reaches each 영업 팀장, not every 영업 직원).
 * Used for the 받은 요청 list, the sidebar count and the right to 접수·반려·완료.
 */
export function receivingTeams(user: Pick<User, "teamId" | "role">): string[] {
  const team = getTeam(user.teamId);
  if (!team) return [];
  return team.parentId && user.role === "leader" ? [team.id, team.parentId] : [team.id];
}

export function sideOf(user: User, actorId: string | null, r: { toTeam: string | null; requesterId: string | null }): RequestSide {
  const receiver = isAdmin(user) || (!!r.toTeam && receivingTeams(user).includes(r.toTeam));
  return { receiver, requester: !!actorId && r.requesterId === actorId };
}

export type RequestAction = { to: RequestStatus; label: string; needsNote?: boolean; danger?: boolean };

/** Buttons a user gets on a request in status `s`. 받는 부서: 접수·진행·완료·지연·반려. 보낸 사람: 취소 (처리 시작 전까지). */
export function actionsFor(s: RequestStatus, side: RequestSide): RequestAction[] {
  const out: RequestAction[] = [];
  if (side.receiver) {
    if (s === "requested") out.push({ to: "accepted", label: "접수" }, { to: "cancelled", label: "반려", needsNote: true, danger: true });
    if (s === "accepted") out.push({ to: "in_progress", label: "진행 시작" });
    if (s === "delayed") out.push({ to: "in_progress", label: "다시 진행" });
    if (s === "accepted" || s === "in_progress" || s === "delayed") out.push({ to: "done", label: "완료" });
    if (s === "accepted" || s === "in_progress") out.push({ to: "delayed", label: "지연", needsNote: true, danger: true });
  }
  if (side.requester && (s === "requested" || s === "accepted") && !out.some((a) => a.to === "cancelled")) {
    out.push({ to: "cancelled", label: "요청 취소", needsNote: true, danger: true });
  }
  return out;
}

/** Same check on the server: is `to` one of the actions this side may take from `from`? */
export const canMove = (from: RequestStatus, to: RequestStatus, side: RequestSide) => actionsFor(from, side).some((a) => a.to === to);

export const requestCode = (no: number) => `R-${String(no).padStart(4, "0")}`;

/** Days until the due date (negative = past). null when there is no due date. */
export function daysUntil(due: string | null, today: string): number | null {
  if (!due) return null;
  return Math.round((Date.parse(due) - Date.parse(today)) / 86_400_000);
}

export type NewRequestInput = { toTeam: string; title: string; body: string; dueDate: string | null };

/** Form → checked input. Team ids are checked by the caller against the org. */
export function parseNewRequest(f: Record<string, unknown>, today: string): { value: NewRequestInput } | { error: string } {
  const s = (k: string) => String(f[k] ?? "").trim();
  const toTeam = s("toTeam");
  const title = s("title");
  const body = s("body");
  const due = s("dueDate");
  if (!toTeam) return { error: "받는 부서를 고르세요." };
  if (!title) return { error: "제목을 쓰세요." };
  if (title.length > 200) return { error: "제목은 200자까지 쓸 수 있습니다." };
  if (body.length > 4000) return { error: "내용은 4,000자까지 쓸 수 있습니다." };
  if (due && !/^\d{4}-\d{2}-\d{2}$/.test(due)) return { error: "기한 날짜 형식이 맞지 않습니다." };
  if (due && due < today) return { error: "기한은 오늘 이후로 고르세요." };
  return { value: { toTeam, title, body, dueDate: due || null } };
}
