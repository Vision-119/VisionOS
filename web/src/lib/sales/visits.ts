// 영업기획팀 영업보고 — 방문 기록·계획의 규칙 (DB·화면 공용, 순수 함수만).
// 원본: 「VS영업기획 현황판」 artifact 의 영업보고 화면.

export const V_REGIONS = [
  "서울", "부산", "대구", "인천", "광주", "대전", "울산", "세종", "경기",
  "강원", "충북", "충남", "전북", "전남", "경북", "경남", "제주", "전국",
] as const;

export const V_STATUSES = ["완료", "못만남", "계획", "확정"] as const;
export type VisitStatus = (typeof V_STATUSES)[number];

/** 호응도: ○ 좋음 · △ 보통 · × 낮음 · - 미정 */
export const V_REACT = { "○": "좋음", "△": "보통", "×": "낮음", "-": "미정" } as const;
export type VisitReact = keyof typeof V_REACT;

export type Visit = {
  id: string;
  region: string;
  org: string;
  dept: string;
  date: string | null; // YYYY-MM-DD
  status: VisitStatus;
  react: VisitReact | null;
  pos: string;
  name: string;
  tel: string;
  email: string;
  memo: string;
  next: string;
  note: string;
  source: "web" | "excel" | "artifact";
  createdBy: string | null;
  createdByEmail: string | null;
  updatedBy: string | null;
  updatedAt: string;
};

export type VisitInput = Omit<Visit, "id" | "source" | "createdBy" | "createdByEmail" | "updatedBy" | "updatedAt">;

/** 계획·확정 = 아직 안 간 방문. */
export const isPending = (s: VisitStatus) => s === "계획" || s === "확정";

const MAX = { short: 200, long: 4000 };
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** 폼 값을 검사해 저장할 값으로 바꾼다. 문제가 있으면 { error }. */
export function parseVisitInput(raw: Record<string, unknown>): { value: VisitInput } | { error: string } {
  const s = (k: string) => String(raw[k] ?? "").trim();
  const org = s("org");
  if (!org) return { error: "기관명을 적어 주세요." };

  const region = s("region");
  if (region && !(V_REGIONS as readonly string[]).includes(region)) return { error: "광역을 목록에서 고르세요." };

  const status = (s("status") || "완료") as VisitStatus;
  if (!V_STATUSES.includes(status)) return { error: "상태를 고르세요." };

  const reactRaw = s("react");
  if (reactRaw && !(reactRaw in V_REACT)) return { error: "호응도를 고르세요." };

  const date = s("date");
  if (date && (!DATE.test(date) || isNaN(new Date(`${date}T00:00:00`).getTime()))) return { error: "방문일 형식이 올바르지 않습니다." };

  const email = s("email");
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "이메일 형식이 올바르지 않습니다." };

  const short = ["org", "region", "dept", "pos", "name", "tel", "email"];
  const long = ["memo", "next", "note"];
  if (short.some((k) => s(k).length > MAX.short)) return { error: "200자 이내로 입력하세요." };
  if (long.some((k) => s(k).length > MAX.long)) return { error: "메모는 4,000자 이내로 입력하세요." };

  return {
    value: {
      region,
      org,
      dept: s("dept"),
      date: date || null,
      status,
      react: (reactRaw || null) as VisitReact | null,
      pos: s("pos"),
      name: s("name"),
      tel: s("tel"),
      email,
      memo: s("memo"),
      next: s("next"),
      note: s("note"),
    },
  };
}

/** 다음 할 일: 한 줄에 하나. */
export const nextItems = (next: string) =>
  next
    .split(/\r?\n/)
    .map((l) => l.replace(/^[-•·\s]+/, "").trim())
    .filter(Boolean);

/** D-day 표시: 오늘 = D-day, 지난 날 = D+n. */
export function dday(date: string, today: string) {
  const d = Math.round((new Date(`${date}T00:00:00`).getTime() - new Date(`${today}T00:00:00`).getTime()) / 86400000);
  return d === 0 ? "D-day" : d > 0 ? `D-${d}` : `D+${-d}`;
}

/** 위쪽 다섯 칸의 숫자 (artifact 와 같은 계산). */
export function visitStats(visits: Visit[], today: string) {
  const done = visits.filter((v) => !isPending(v.status));
  const upcoming = visits
    .filter((v) => isPending(v.status) && v.date && v.date >= today)
    .sort((a, b) => (a.date! < b.date! ? -1 : 1));
  const month = today.slice(0, 7);
  const react = { "○": 0, "△": 0, "×": 0 };
  done.forEach((v) => {
    if (v.react && v.react in react) react[v.react as keyof typeof react]++;
  });
  const plans = visits.filter((v) => v.status === "계획");
  return {
    upcoming: upcoming.length,
    nearest: upcoming[0]?.date ? dday(upcoming[0].date, today) : null,
    followUps: done.filter((v) => v.next.trim()).length,
    done: done.length,
    orgs: new Set(done.map((v) => `${v.region}|${v.org}`)).size,
    doneThisMonth: done.filter((v) => v.date?.startsWith(month)).length,
    react,
    completed: done.filter((v) => v.status === "완료").length,
    missed: done.filter((v) => v.status === "못만남").length,
    plans: plans.length,
    plansDated: plans.filter((v) => v.date).length,
    confirmed: visits.filter((v) => v.status === "확정").length,
  };
}

/** 검색: 기관·부서·담당자·내용·지역. 공백으로 나눈 낱말이 모두 들어 있어야 한다. */
export function matchesQuery(v: Visit, q: string) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const hay = [v.org, v.dept, v.pos, v.name, v.memo, v.next, v.note, v.region].join(" ").toLowerCase();
  return words.every((w) => hay.includes(w));
}

/** 최근 방문이 위로: 날짜 내림차순, 날짜 없는 기록은 맨 뒤. */
export const byDateDesc = (a: Visit, b: Visit) => (b.date ?? "").localeCompare(a.date ?? "") || b.updatedAt.localeCompare(a.updatedAt);

/* ── 기관별 흐름: 방문은 지우지 않고 쌓는다. 계약이 되면 기관 단계를 닫는다. ── */

export const T_STAGES = ["영업중", "계약", "중단"] as const;
export type TargetStage = (typeof T_STAGES)[number];
export type Target = { region: string; orgKey: string; stage: TargetStage; note: string; date: string | null };

/** 같은 기관을 찾는 열쇠: 공백을 뺀 기관명. */
export const orgKey = (org: string) => org.replace(/\s+/g, "");
export const targetId = (region: string, org: string) => `${region}|${orgKey(org)}`;

/** 같은 기관 다음 방문: 마지막 방문에서 기관·부서·담당자만 옮겨 오고, 내용은 비운다. */
export function prefillNextVisit(last: Visit, status: VisitStatus, today: string): Partial<VisitInput> {
  return {
    region: last.region,
    org: last.org,
    dept: last.dept,
    pos: last.pos,
    name: last.name,
    tel: last.tel,
    email: last.email,
    status,
    date: status === "완료" ? today : null,
    // 지난번 '다음 할 일' 을 이번 준비 메모로 넘겨 준다.
    memo: isPending(status) && last.next ? `지난 방문(${last.date ?? "날짜 미상"}) 다음 할 일:\n${last.next}` : "",
  };
}

export type OrgGroup = {
  id: string;
  region: string;
  org: string;
  stage: TargetStage;
  stageNote: string;
  stageDate: string | null;
  visits: Visit[]; // 최근 것부터, 계획·확정 포함
  done: number;
  lastDone: string | null;
  pendingNext: Visit | null; // 가장 가까운 계획·확정
  openNext: string; // 마지막 완료 방문의 다음 할 일
};

/** 기관마다 방문 이력을 묶는다. 영업 중 → 중단 → 계약 순, 안에서는 최근 방문 순. */
export function groupByOrg(visits: Visit[], targets: Target[]): OrgGroup[] {
  const t = new Map(targets.map((x) => [`${x.region}|${x.orgKey}`, x]));
  const m = new Map<string, OrgGroup>();
  for (const v of [...visits].sort(byDateDesc)) {
    const id = targetId(v.region, v.org);
    let g = m.get(id);
    if (!g) {
      const tg = t.get(id);
      g = {
        id,
        region: v.region,
        org: v.org,
        stage: tg?.stage ?? "영업중",
        stageNote: tg?.note ?? "",
        stageDate: tg?.date ?? null,
        visits: [],
        done: 0,
        lastDone: null,
        pendingNext: null,
        openNext: "",
      };
      m.set(id, g);
    }
    g.visits.push(v);
    if (!isPending(v.status)) {
      g.done++;
      if (!g.lastDone) {
        g.lastDone = v.date;
        g.openNext = v.next;
        // 기관 이름은 실제로 다녀온 마지막 기록의 표기를 따른다 (계획에 적은 표기보다 믿을 만함).
        g.org = v.org;
      }
    } else if (v.date && (!g.pendingNext?.date || v.date < g.pendingNext.date)) {
      g.pendingNext = v;
    } else if (!g.pendingNext) {
      g.pendingNext = v;
    }
  }
  const order: Record<TargetStage, number> = { 영업중: 0, 중단: 1, 계약: 2 };
  return [...m.values()].sort(
    (a, b) => order[a.stage] - order[b.stage] || (b.visits[0]?.date ?? "").localeCompare(a.visits[0]?.date ?? ""),
  );
}
