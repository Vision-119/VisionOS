-- 로그인 세션 버전 (2026-12-14)
-- 로그인 쿠키에는 「사용자 id · 세션 버전 · 만료 시각」이 서명되어 들어간다.
-- 이 숫자를 올리면 그 사람의 모든 브라우저에서 기존 로그인이 끝난다
-- (비밀번호 설정·초기화, 재직 상태 변경 때 앱이 올린다).
ALTER TABLE app_user ADD COLUMN session_version integer NOT NULL DEFAULT 1;

COMMENT ON COLUMN app_user.session_version IS
  '로그인 쿠키 버전. 올리면 이 사람의 기존 로그인이 모두 끝남 (비밀번호 설정·초기화, 상태 변경)';
