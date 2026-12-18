import { describe, expect, it } from "vitest";
import { decodeToken, encodeToken, REMEMBER_TTL_SEC, SESSION_TTL_SEC } from "./sessionToken";

const ID = "6f1c2a7e-1111-4222-8333-944455556666";
const NOW = Date.UTC(2026, 11, 14, 0, 0, 0);

describe("session token", () => {
  it("round-trips id, version and expiry", () => {
    const t = encodeToken("session", ID, 3, SESSION_TTL_SEC, NOW);
    expect(decodeToken("session", t, NOW)).toEqual({ userId: ID, version: 3, exp: NOW / 1000 + SESSION_TTL_SEC });
  });

  it("works for test ids that contain dots", () => {
    const t = encodeToken("session", "test-kd.admin", 0, SESSION_TTL_SEC, NOW);
    expect(decodeToken("session", t, NOW)?.userId).toBe("test-kd.admin");
  });

  it("is refused once expired: 12 hours without 로그인 유지, 30 days with it", () => {
    const short = encodeToken("session", ID, 1, SESSION_TTL_SEC, NOW);
    const long = encodeToken("session", ID, 1, REMEMBER_TTL_SEC, NOW);
    const after13h = NOW + 13 * 3600_000;
    expect(decodeToken("session", short, after13h)).toBeNull();
    expect(decodeToken("session", long, after13h)).not.toBeNull();
    expect(decodeToken("session", long, NOW + 31 * 86400_000)).toBeNull();
  });

  it("can't be forged: changed id, version or expiry, or a pending token used as a session", () => {
    const t = encodeToken("session", ID, 1, SESSION_TTL_SEC, NOW);
    const [id, ver, exp, sig] = t.split(".");
    expect(decodeToken("session", `${id}.${Number(ver) + 1}.${exp}.${sig}`, NOW)).toBeNull();
    expect(decodeToken("session", `${id}.${ver}.${Number(exp) + 86400 * 365}.${sig}`, NOW)).toBeNull();
    expect(decodeToken("session", `7${id.slice(1)}.${ver}.${exp}.${sig}`, NOW)).toBeNull();
    expect(decodeToken("session", encodeToken("pending", ID, 1, 900, NOW), NOW)).toBeNull();
    expect(decodeToken("session", `${ID}.sig`, NOW)).toBeNull();
    expect(decodeToken("session", "", NOW)).toBeNull();
  });
});
