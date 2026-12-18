// 테스트 계정(test-…@vos.test)은 화면 확인용이다. 공용 DB(Supabase·사내 서버)에는 쓰지 않고,
// DATABASE_URL 이 로컬 Docker DB 일 때만 저장할 수 있다. 저장하는 서버 액션은 맨 앞에서 이것을 본다.
// (저장소의 ensureAppUser 도 같은 규칙으로 막는다: 액션이 빠뜨려도 공용 DB 에는 들어가지 않는다.)
import "server-only";
import { isLocalDb } from "./pg";

export const TEST_READONLY = "테스트 계정은 화면 확인용이라 저장하지 않습니다. 실제 계정으로 로그인하세요.";

/** True when this signed-in account is a test account and the database is not a local one. */
export const testWriteBlocked = (user: { test?: boolean }) => !!user.test && !isLocalDb();
