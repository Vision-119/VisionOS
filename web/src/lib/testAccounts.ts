import type { User } from "../types";
import { MEMBER_TEAMS } from "./org";

// Test accounts for checking each department's view: an admin, the 영업본부 head, and a 팀장 + 팀원 per
// team (one account for 임원실·자회사). They are NOT in the database: they live only in this list, sign in
// with TEST_PASSWORD and skip the first-login step.
// Development only: a production build never turns them on, whatever TEST_ACCOUNTS says, because anyone
// who knows the address and TEST_PASSWORD could sign in as 관리자. TEST_ACCOUNTS=off hides them in development.

const PRODUCTION = process.env.NODE_ENV === "production";

export const TEST_PASSWORD = "1234";

/**
 * The temporary password for real staff who haven't chosen their own yet (first login).
 * In production it must be set (FIRST_LOGIN_PASSWORD, at least 8 characters) or first login stays closed:
 * a known default would let anyone who guesses a colleague's address take over the account.
 * Development falls back to 1234.
 */
export const FIRST_LOGIN_PASSWORD: string | null = (() => {
  const v = process.env.FIRST_LOGIN_PASSWORD ?? "";
  if (PRODUCTION) return v.length >= 8 ? v : null;
  return v || "1234";
})();

export const TEST_ACCOUNTS_ENABLED = !PRODUCTION && process.env.TEST_ACCOUNTS !== "off";

const DOMAIN = "vos.test";

const row = (local: string, name: string, title: string, role: User["role"], teamId: string | null): User => ({
  id: `test-${local}`,
  name,
  title,
  email: `test-${local}@${DOMAIN}`,
  ext: "",
  role,
  teamId,
  test: true,
});

const ALL: User[] = [
  { ...row("admin", "테스트 관리자", "관리자", "admin", null), superAdmin: true },
  row("sales-head", "테스트 본부장", "본부장", "leader", "sales"),
  ...MEMBER_TEAMS.flatMap((t) =>
    t.noRoles || t.subsidiary
      ? [row(`${t.id}-member`, `${t.name} ${t.noRoles ? "임원" : "직원"}`, t.noRoles ? "이사" : "사원", "member", t.id)]
      : [row(`${t.id}-leader`, `${t.name} 팀장`, "팀장", "leader", t.id), row(`${t.id}-member`, `${t.name} 팀원`, "사원", "member", t.id)],
  ),
];

export const testAccounts = (): User[] => (TEST_ACCOUNTS_ENABLED ? ALL : []);

export const testAccountById = (id: string) => testAccounts().find((u) => u.id === id) ?? null;

export const testAccountByEmail = (email: string) => testAccounts().find((u) => u.email === email.trim().toLowerCase()) ?? null;
