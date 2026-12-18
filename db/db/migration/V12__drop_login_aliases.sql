-- 로그인 별칭 칸 정리 (2026-12-14)
-- 모두 이메일 하나로 로그인한다(Microsoft 로그인도 이메일로 찾음). 다른 주소로 로그인하는 사람은
-- app_user.email 을 그 주소로 둔다. 운영 DB 에서는 이 칸이 이미 손으로 지워져 있어서 IF EXISTS 로 맞춘다.
DROP INDEX IF EXISTS app_user_aliases_idx;
ALTER TABLE app_user DROP COLUMN IF EXISTS login_aliases;
