-- V7 · 직원 명부를 DB 로 옮긴다 (web/data/staff.json · STAFF_JSON 대체, 2026-12-11)
--
-- 사람·소속·권한은 V1 의 표를 그대로 쓴다:
--   app_user         사람 한 명 = 한 줄 (로그인 이메일, 이름, 직급, 내선, 비밀번호 해시)
--   user_membership  사람 → 부서 (소속). is_primary = 주 소속, is_leader = 그 부서 팀장(본부장)
--   user_role        사람 → 권한. 'master_admin' = 포털 관리자
--   department       회사별 부서. app_key = 포털 코드의 팀 id (web/src/lib/org.ts)
--
-- 직원 명단(개인정보)은 이 파일에 넣지 않는다. tools/staff-import 로 git 밖 CSV 에서 넣는다.

-- 1. 사람 ----------------------------------------------------------------
ALTER TABLE app_user
  ADD COLUMN ext             text,                                -- 내선번호
  ADD COLUMN login_aliases   text[] NOT NULL DEFAULT '{}',        -- 같은 사람으로 로그인되는 다른 주소 (Microsoft 365 UPN 등)
  ADD COLUMN password_hash   text,                                -- scrypt$salt$hash. NULL = 아직 비밀번호를 만들지 않음 (첫 로그인 필요)
  ADD COLUMN password_set_at timestamptz,
  ADD COLUMN is_system       boolean NOT NULL DEFAULT false,      -- 기술용 계정 (조직도·연락망에 안 보임)
  ADD COLUMN last_login_at   timestamptz,
  ADD COLUMN updated_at      timestamptz NOT NULL DEFAULT now();

-- 이메일은 소문자로만 저장한다 (로그인 비교를 단순하고 확실하게).
UPDATE app_user SET email = lower(email) WHERE email <> lower(email);
ALTER TABLE app_user ADD CONSTRAINT app_user_email_lower CHECK (email = lower(email));
CREATE INDEX app_user_aliases_idx ON app_user USING gin (login_aliases);

-- 2. 소속 ----------------------------------------------------------------
ALTER TABLE user_membership ADD COLUMN is_leader boolean NOT NULL DEFAULT false;
-- 주 소속은 한 사람에 하나만.
CREATE UNIQUE INDEX user_membership_one_primary ON user_membership (user_id) WHERE is_primary;

-- 3. 부서 ----------------------------------------------------------------
ALTER TABLE department
  ADD COLUMN app_key    text UNIQUE,                  -- 포털 팀 id: executive, sales, tech-sales …
  ADD COLUMN sort_order int NOT NULL DEFAULT 0,
  ADD COLUMN no_roles   boolean NOT NULL DEFAULT false; -- 팀원/팀장 구분 없음 (임원실)

INSERT INTO department (company_id, code, name, app_key, sort_order, no_roles)
SELECT c.id, v.code, v.name, v.app_key, v.ord, v.no_roles
FROM company c
JOIN (VALUES
  ('VISION', 'EXEC',       '임원실',         'executive',      10, true),
  ('VISION', 'MGMT',       '경영지원팀',     'management',     20, false),
  ('VISION', 'SALES',      '영업본부',       'sales',          30, false),
  ('VISION', 'TECH_SALES', '기술영업팀',     'tech-sales',     31, false),
  ('VISION', 'SALES_PLAN', '영업기획팀',     'sales-planning', 32, false),
  ('VISION', 'PR',         '홍보팀',         'pr',             33, false),
  ('VISION', 'PROD',       '생산팀',         'production',     40, false),
  ('VISION', 'RND',        '기업부설연구소', 'rnd',            50, false),
  ('SOGONG', 'SOGONG',     '소공',           'sogong',         90, false),
  ('UDPSYS', 'UDPSYS',     '유디피시스',     'udpsys',         91, false)
) AS v(company, code, name, app_key, ord, no_roles) ON v.company = c.code;

UPDATE department SET parent_id = (SELECT id FROM department WHERE app_key = 'sales')
WHERE app_key IN ('tech-sales', 'sales-planning', 'pr');
