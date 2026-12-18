"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { encodePreview, getRealSession, PREVIEW_COOKIE, PREVIEW_COOKIE_OPTIONS, type Preview } from "./auth";
import { deptHref, getTeam } from "./org";

/** 관리자: see the site as staff of `teamId` (팀원 or 팀장) would. Opens that department's main page. */
export async function startPreview(teamId: string, role: Preview["role"]) {
  const real = await getRealSession();
  if (!real || real.role !== "admin") redirect("/");
  if (!getTeam(teamId) || (role !== "leader" && role !== "member")) return;
  (await cookies()).set(PREVIEW_COOKIE, encodePreview({ teamId, role }), PREVIEW_COOKIE_OPTIONS);
  redirect(deptHref(teamId));
}

/** Leave the preview and go back to 관리자 모드. */
export async function stopPreview() {
  (await cookies()).delete(PREVIEW_COOKIE);
  redirect("/");
}
