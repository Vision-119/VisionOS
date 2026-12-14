import { afterEach, describe, expect, it, vi } from "vitest";

// The module reads the environment once, when it loads: reload it for every case.
async function load(env: { NODE_ENV: string; FIRST_LOGIN_PASSWORD?: string; TEST_ACCOUNTS?: string }) {
  vi.resetModules();
  vi.stubEnv("NODE_ENV", env.NODE_ENV);
  vi.stubEnv("FIRST_LOGIN_PASSWORD", env.FIRST_LOGIN_PASSWORD ?? "");
  vi.stubEnv("TEST_ACCOUNTS", env.TEST_ACCOUNTS ?? "");
  return import("./testAccounts");
}

afterEach(() => vi.unstubAllEnvs());

describe("first login and test accounts in production", () => {
  it("first login is closed in production without FIRST_LOGIN_PASSWORD (no 1234 default)", async () => {
    expect((await load({ NODE_ENV: "production" })).FIRST_LOGIN_PASSWORD).toBeNull();
  });
  it("a short FIRST_LOGIN_PASSWORD also keeps it closed in production", async () => {
    expect((await load({ NODE_ENV: "production", FIRST_LOGIN_PASSWORD: "1234" })).FIRST_LOGIN_PASSWORD).toBeNull();
  });
  it("a set FIRST_LOGIN_PASSWORD opens it", async () => {
    expect((await load({ NODE_ENV: "production", FIRST_LOGIN_PASSWORD: "Vision-2026!" })).FIRST_LOGIN_PASSWORD).toBe("Vision-2026!");
  });
  it("development falls back to 1234", async () => {
    expect((await load({ NODE_ENV: "development" })).FIRST_LOGIN_PASSWORD).toBe("1234");
  });
  it("test accounts never turn on in production, even with TEST_ACCOUNTS=on", async () => {
    const m = await load({ NODE_ENV: "production", TEST_ACCOUNTS: "on" });
    expect(m.TEST_ACCOUNTS_ENABLED).toBe(false);
    expect(m.testAccountByEmail("test-admin@vos.test")).toBeNull();
  });
  it("development has them unless TEST_ACCOUNTS=off", async () => {
    expect((await load({ NODE_ENV: "development" })).TEST_ACCOUNTS_ENABLED).toBe(true);
    expect((await load({ NODE_ENV: "development", TEST_ACCOUNTS: "off" })).TEST_ACCOUNTS_ENABLED).toBe(false);
  });
});
