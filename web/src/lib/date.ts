import { connection } from "next/server";

/** Today as YYYY-MM-DD (Korea time). Async: marks the render as request-time, as Next requires for new Date(). Server only. */
export async function today() {
  await connection();
  return new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" });
}
