import "server-only";
import { readFileSync } from "node:fs";
import { Pool, type PoolConfig } from "pg";

/** 저장소 함수가 받는 DB 핸들. Pool 이거나, 테스트의 트랜잭션 Client. */
export type Db = { query: Pool["query"] };

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "db"]);

/**
 * 원격 DB(Supabase 등)는 항상 SSL. 로컬 Docker DB 는 SSL 없음.
 * DATABASE_CA_CERT 에 CA 인증서 파일 경로가 있으면 인증서까지 검증하고,
 * 없으면 암호화만 한다 (Supabase 는 자체 CA 라 기본 신뢰 목록으로는 검증되지 않음).
 */
export function sslFor(connectionString: string | undefined): PoolConfig["ssl"] {
  if (!connectionString) return undefined;
  let host: string;
  try {
    host = new URL(connectionString).hostname.replace(/^\[|\]$/g, "");
  } catch {
    return undefined;
  }
  if (LOCAL_HOSTS.has(host)) return undefined;
  const caPath = process.env.DATABASE_CA_CERT;
  return caPath ? { ca: readFileSync(caPath, "utf8"), rejectUnauthorized: true } : { rejectUnauthorized: false };
}

/** DATABASE_URL 이 이 PC·사내 Docker 의 로컬 DB 인가 (테스트 계정이 쓸 수 있는 유일한 DB). */
export function isLocalDb(connectionString: string | undefined = process.env.DATABASE_URL): boolean {
  if (!connectionString) return false;
  try {
    return LOCAL_HOSTS.has(new URL(connectionString).hostname.replace(/^\[|\]$/g, ""));
  } catch {
    return false;
  }
}

// Pool 은 첫 쿼리 때 연결하므로 가져오기만 해서는 DB 에 닿지 않는다.
// DATABASE_URL 은 사내/개발 PC 의 .env 에서 읽는다 (값은 코드에 두지 않음).
// 개발 중에는 코드가 다시 불러와질 때마다 새 Pool 이 생기지 않도록 globalThis 에 하나만 둔다.
// 연결이 10초 안에 안 되면 기다리지 않고 실패한다(기본값은 끝없이 기다림).
const g = globalThis as typeof globalThis & { __vosPool?: Pool };
export const pool: Pool =
  g.__vosPool ??
  (g.__vosPool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: sslFor(process.env.DATABASE_URL),
    connectionTimeoutMillis: 10_000,
    keepAlive: true,
  }));
// 서버가 쉬던 연결을 끊으면 Pool 이 'error' 를 낸다. 잡지 않으면 프로세스가 죽는다.
if (!pool.listenerCount("error")) pool.on("error", (e) => console.error("[db] idle client error:", e.message));
