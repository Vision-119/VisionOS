import type { User } from "../types";
import { findScreen, screensOf } from "./menu";
import { getTeam, ORG } from "./org";
import { isAdmin } from "./permissions";

// Which department screens are shared read-only, and with whom.
// In-memory like the rest of lib/db.ts — resets on restart; moves to the API later.
//
// Rules (decided 2026-12-02):
// - Each department's 공유용 page is edited by that department's 팀장, or by 관리자.
//   A division head (영업본부) controls only 영업본부's own screens, not its sub-teams'.
// - Nothing is shared by default. Only screens marked `shareable` in lib/menu.ts can be shared.
// - Sharing with a division (영업본부) also reaches its sub-teams.

type ShareEntry = { targets: Set<string>; updatedBy: string; updatedAt: string };

const shares = new Map<string, ShareEntry>();
const keyOf = (teamId: string, screenKey: string) => `${teamId}:${screenKey}`;

// Example shares so 공유 받은 화면 isn't empty while testing.
const SEED: [string, string, string[]][] = [
  ["production", "calendar", ["sales", "tech-sales"]],
  ["pr", "confirmed", ["production"]],
  ["rnd", "products", ["sales", "production"]],
  ["rnd", "certs", ["sales", "management"]],
  ["tech-sales", "history", ["production"]],
];
for (const [team, screen, targets] of SEED) {
  shares.set(keyOf(team, screen), { targets: new Set(targets), updatedBy: "시스템", updatedAt: "2026-12-02" });
}

export const canEditSharing = (user: User, teamId: string) =>
  isAdmin(user) || (user.role === "leader" && user.teamId === teamId);

/** Departments a screen can be shared with (everyone except the owner). */
export const shareTargets = (ownerTeamId: string) => ORG.filter((t) => t.id !== ownerTeamId && !t.subsidiary);

export function shareState(teamId: string, screenKey: string) {
  const entry = shares.get(keyOf(teamId, screenKey));
  return { targets: [...(entry?.targets ?? [])], updatedBy: entry?.updatedBy, updatedAt: entry?.updatedAt };
}

/** Replaces all of a department's sharing at once (the 공유용 form saves the whole matrix). */
export function saveSharing(teamId: string, selection: Record<string, string[]>, by: string) {
  const validTargets = new Set(shareTargets(teamId).map((t) => t.id));
  const now = new Date().toISOString().slice(0, 10);
  for (const screen of screensOf(teamId)) {
    if (!screen.shareable) continue;
    const next = (selection[screen.key] ?? []).filter((t) => validTargets.has(t));
    const prev = shareState(teamId, screen.key).targets;
    const changed = next.length !== prev.length || next.some((t) => !prev.includes(t));
    if (!changed) continue;
    shares.set(keyOf(teamId, screen.key), { targets: new Set(next), updatedBy: by, updatedAt: now });
  }
}

/** The teams a user receives shares as: their own team and, for a sub-team, its division. */
const receivingTeams = (user: User) => {
  const own = getTeam(user.teamId);
  return own ? [own.id, ...(own.parentId ? [own.parentId] : [])] : [];
};

export type ReceivedShare = { teamId: string; screenKey: string; label: string };

/** Screens other departments shared with this user (공유 받은 화면). */
export function receivedShares(user: User): ReceivedShare[] {
  const mine = receivingTeams(user);
  const out: ReceivedShare[] = [];
  for (const [key, entry] of shares) {
    const [teamId, screenKey] = key.split(":");
    if (teamId === user.teamId || !mine.some((t) => entry.targets.has(t))) continue;
    const screen = findScreen(teamId, screenKey);
    if (screen?.shareable) out.push({ teamId, screenKey, label: screen.label });
  }
  return out;
}

/** May this user open the read-only view of another department's screen? */
export const canViewShared = (user: User, teamId: string, screenKey: string) =>
  isAdmin(user) || receivedShares(user).some((s) => s.teamId === teamId && s.screenKey === screenKey);
