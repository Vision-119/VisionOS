import "server-only";
import { Pool } from "pg";

/** 저장소 함수가 받는 DB 핸들. Pool 이거나, 테스트의 트랜잭션 Client. */
export type Db = { query: Pool["query"] };

// Pool 은 첫 쿼리 때 연결하므로 가져오기만 해서는 DB 에 닿지 않는다.
// DATABASE_URL 은 사내/개발 PC 의 .env 에서 읽는다 (값은 코드에 두지 않음).
export const pool: Pool = new Pool({ connectionString: process.env.DATABASE_URL });
