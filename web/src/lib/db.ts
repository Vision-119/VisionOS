import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import type { Contact, Item, Product, SentMail, User } from "../types";
import { MEMBER_TEAMS } from "./org";

// In-memory store seeded from the staff directory. Resets on server restart;
// replace with the backend API.
//
// Real staff come from (first match wins):
//   1. STAFF_JSON env var — the contents of staff.json, raw JSON or base64. Use this on
//      Vercel / Docker, where the git-ignored file isn't deployed.
//   2. data/staff.json (git-ignored: personal data) — local development.
// Otherwise: in development the fake data/staff.example.json; in production NOBODY but
// BUILT_IN_STAFF — the example list has a known admin account that the shared temporary
// password would unlock.
// A broken STAFF_JSON is logged and skipped instead of crashing the build/server.

export const DEMO_PASSWORD = "1234";

const STAFF_FILE = path.join(process.cwd(), "data", "staff.json");
const EXAMPLE_FILE = path.join(process.cwd(), "data", "staff.example.json");
const IS_PRODUCTION = process.env.NODE_ENV === "production";

type StaffRow = Omit<User, "id">;

/** Parses STAFF_JSON, forgiving common paste mistakes (wrapping quotes, line breaks in base64, BOM). */
function parseStaffJson(value: string): StaffRow[] {
  let raw = value.trim().replace(/^﻿/, "");
  if (/^(["'])[\s\S]*\1$/.test(raw)) raw = raw.slice(1, -1).trim();
  const text = raw.startsWith("[")
    ? raw
    : Buffer.from(raw.replace(/\s+/g, ""), "base64").toString("utf8").replace(/^﻿/, "");
  const parsed: unknown = JSON.parse(text);
  if (!Array.isArray(parsed)) throw new Error("not a JSON array");
  return parsed as StaffRow[];
}

function loadStaffFromEnv(): StaffRow[] | null {
  const value = process.env.STAFF_JSON;
  if (!value?.trim()) return null;
  try {
    return parseStaffJson(value);
  } catch (err) {
    // Never print the value itself: it's personal data.
    console.error(
      `[db] STAFF_JSON is set but can't be read (${(err as Error).message}; ${value.length} chars). ` +
        `Re-copy it with: [Convert]::ToBase64String([IO.File]::ReadAllBytes("data/staff.json"))`,
    );
    return null;
  }
}

const envRows = loadStaffFromEnv();
const hasStaffFile = existsSync(STAFF_FILE);

/** True only in development without a real staff list (drives the demo hint on the login page). */
export const USING_EXAMPLE_STAFF = !envRows && !hasStaffFile && !IS_PRODUCTION;

const rows: StaffRow[] =
  envRows ??
  (hasStaffFile
    ? JSON.parse(readFileSync(STAFF_FILE, "utf8"))
    : USING_EXAMPLE_STAFF
      ? JSON.parse(readFileSync(EXAMPLE_FILE, "utf8"))
      : []);

if (!envRows && !hasStaffFile && IS_PRODUCTION) {
  console.warn("[db] No staff list (STAFF_JSON missing or unreadable) — only built-in accounts can sign in.");
}

// Accounts that must always be able to sign in, even when the staff directory
// isn't deployed (e.g. production). Only work email addresses — no personal data.
const BUILT_IN_STAFF: StaffRow[] = [
  {
    name: "케이디",
    title: "주임",
    email: "kaydee@vision119.com",
    aliases: ["kaydee21@v119n.onmicrosoft.com"],
    ext: "",
    role: "admin",
    teamId: "management",
  },
];

for (const b of BUILT_IN_STAFF) {
  if (!rows.some((r) => r.email?.toLowerCase() === b.email)) rows.push(b);
}

// Test accounts for checking each department's view: an admin, the 영업본부 head, and a
// 팀장 + 팀원 per team. They sign in with DEMO_PASSWORD and skip the first-login step.
// On automatically in development; elsewhere only with TEST_ACCOUNTS=on (never by default,
// because anyone who knows the address and DEMO_PASSWORD could sign in).
export const TEST_ACCOUNTS_ENABLED = process.env.TEST_ACCOUNTS
  ? process.env.TEST_ACCOUNTS === "on"
  : !IS_PRODUCTION;

const TEST_DOMAIN = "vos.test";
const testRow = (local: string, name: string, title: string, role: User["role"], teamId: string | null): StaffRow => ({
  name,
  title,
  email: `test-${local}@${TEST_DOMAIN}`,
  ext: "",
  role,
  teamId,
  test: true,
});

const TEST_STAFF: StaffRow[] = [
  testRow("admin", "테스트 관리자", "관리자", "admin", null),
  testRow("sales-head", "테스트 본부장", "본부장", "leader", "sales"),
  ...MEMBER_TEAMS.flatMap((t) => [
    testRow(`${t.id}-leader`, `${t.name} 팀장`, "팀장", "leader", t.id),
    testRow(`${t.id}-member`, `${t.name} 팀원`, "사원", "member", t.id),
  ]),
];

if (TEST_ACCOUNTS_ENABLED) rows.push(...TEST_STAFF);

const users: User[] = rows
  .filter((r) => r.email)
  .map((r) => ({
    ...r,
    id: `u-${r.email.split("@")[0].toLowerCase()}`,
    email: r.email.toLowerCase(),
    aliases: r.aliases?.map((a) => a.toLowerCase()),
  }));

// A couple of sample items per team so pages aren't empty.
const items: Item[] = MEMBER_TEAMS.flatMap((t) => {
  const members = users.filter((u) => u.teamId === t.id);
  const lead = members.find((u) => u.role === "leader") ?? members[0];
  const member = members.find((u) => u !== lead);
  return [
    lead && { id: `i-${t.id}-1`, teamId: t.id, ownerId: lead.id, title: `${t.name} 주간 회의록`, createdAt: "2026-11-03" },
    member && { id: `i-${t.id}-2`, teamId: t.id, ownerId: member.id, title: `${t.name} 업무 보고`, createdAt: "2026-11-04" },
  ].filter((i): i is Item => Boolean(i));
});

// userId → password hash (see lib/password.ts). Users without an entry still use DEMO_PASSWORD
// and must choose a new password on first login. In-memory: lost on restart until there's a real DB.
const passwordHashes = new Map<string, string>();

const products: Product[] = [];

const contacts: Contact[] = [];
const sentMails: SentMail[] = [];

let seq = 0;

const today = () => new Date().toISOString().slice(0, 10);

export const db = {
  users: {
    all: () => users,
    byId: (id: string) => users.find((u) => u.id === id),
    byEmail: (email: string) => {
      const e = email.toLowerCase();
      return users.find((u) => u.email === e || u.aliases?.includes(e));
    },
    inTeam: (teamId: string) => users.filter((u) => u.teamId === teamId),
    update: (id: string, patch: Partial<Pick<User, "role" | "teamId">>) => {
      const user = users.find((u) => u.id === id);
      if (user) Object.assign(user, patch);
    },
    passwordHash: (id: string) => passwordHashes.get(id),
    setPasswordHash: (id: string, hash: string) => {
      passwordHashes.set(id, hash);
    },
  },
  items: {
    byId: (id: string) => items.find((i) => i.id === id),
    inTeam: (teamId: string) => items.filter((i) => i.teamId === teamId),
    create: (data: Omit<Item, "id" | "createdAt">) => {
      items.unshift({ ...data, id: `i-new-${++seq}`, createdAt: today() });
    },
    remove: (id: string) => {
      const idx = items.findIndex((i) => i.id === id);
      if (idx >= 0) items.splice(idx, 1);
    },
  },
  products: {
    all: () => products,
    byCode: (code: string) => products.find((p) => p.code.toLowerCase() === code.toLowerCase()),
    create: (data: Omit<Product, "id" | "createdAt">) => {
      products.unshift({ ...data, id: `p-${++seq}`, createdAt: today() });
    },
    update: (id: string, patch: Partial<Pick<Product, "status">>) => {
      const p = products.find((x) => x.id === id);
      if (p) Object.assign(p, patch);
    },
    remove: (id: string) => {
      const idx = products.findIndex((p) => p.id === id);
      if (idx >= 0) products.splice(idx, 1);
    },
  },
  contacts: {
    byId: (id: string) => contacts.find((c) => c.id === id),
    inTeam: (teamId: string) => contacts.filter((c) => c.teamId === teamId),
    create: (data: Omit<Contact, "id" | "createdAt">) => {
      contacts.unshift({ ...data, id: `c-${++seq}`, createdAt: today() });
    },
    remove: (id: string) => {
      const idx = contacts.findIndex((c) => c.id === id);
      if (idx >= 0) contacts.splice(idx, 1);
    },
  },
  sentMails: {
    inTeam: (teamId: string) => sentMails.filter((m) => m.teamId === teamId),
    log: (data: Omit<SentMail, "id" | "sentAt">) => {
      sentMails.unshift({ ...data, id: `m-${++seq}`, sentAt: new Date().toISOString() });
    },
  },
};
