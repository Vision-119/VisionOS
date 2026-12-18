-- V9 · 로그인 시도 기록과 잠금, 테스트 계정 행 정리 (2026-12-14, 코드 리뷰 반영)
--
-- 1. login_attempt: 비밀번호 로그인을 시도할 때마다 한 줄씩 남는다 (성공·실패 모두).
--    앱은 최근 실패 수를 세어 잠근다: 같은 주소 15분에 5번, 같은 IP 15분에 30번.
--    비밀번호는 남기지 않는다. 주소는 소문자로, 없는 주소도 그대로 남긴다 (무차별 대입을 보기 위해).
--    vos_app 은 추가·조회만 한다 (V3 기본 권한은 SELECT·INSERT·UPDATE → UPDATE 는 회수).
-- 2. V7 전에 ensureAppUser 가 만든 개발용 테스트 계정 행(…@vos.test)을 기술용(is_system)으로 돌린다.
--    조직도·연락처·사용자 관리·요청 알림 대상에 나오지 않게 하기 위해서다. 지우지는 않는다 (기록이 가리킴).

CREATE TABLE login_attempt (
  id         bigserial PRIMARY KEY,
  email      text        NOT NULL,              -- 입력한 주소 (소문자)
  ip         text,                              -- x-forwarded-for 첫 값
  ok         boolean     NOT NULL,
  reason     text,                              -- bad_password · unknown · first_login_closed · locked · first_login
  at         timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX login_attempt_email_at ON login_attempt (email, at DESC);
CREATE INDEX login_attempt_ip_at    ON login_attempt (ip, at DESC);

REVOKE UPDATE ON login_attempt FROM vos_app;

UPDATE app_user SET is_system = true WHERE email LIKE '%@vos.test' AND NOT is_system;
