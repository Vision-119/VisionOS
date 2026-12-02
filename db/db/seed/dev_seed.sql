-- 개발 PC 전용 가짜 데이터. 사내 서버에는 절대 넣지 않는다.
-- (migration 폴더 밖에 있어서 Flyway가 자동으로 넣지 않음. scripts\seed-dev.ps1 로만 실행)
-- 사람 · 거래처 · 사업은 모두 가짜. 금액 · 단가 · 원가는 넣지 않는다.
-- 부서 이름·순서는 확인 필요 (영업본부: 공용 → 홍보팀 → 영업팀 → 기술영업팀 순서 규칙 반영).

BEGIN;

-- 부서 (비전정보통신)
WITH c AS (SELECT id FROM company WHERE code = 'VISION')
INSERT INTO department (company_id, code, name, nas_folder)
SELECT c.id, v.code, v.name, v.nas FROM c, (VALUES
  ('EXEC',     '임원실',        NULL),
  ('MGMT',     '경영지원팀',    NULL),
  ('SALES_HQ', '영업본부',      '02.영업본부'),
  ('PROD',     '생산팀',        '05.생산팀'),
  ('RND',      '기업부설연구소', '04.기업부설연구소')
) AS v(code, name, nas);

WITH c AS (SELECT id FROM company WHERE code = 'VISION'),
     hq AS (SELECT d.id FROM department d JOIN company c ON c.id = d.company_id WHERE c.code = 'VISION' AND d.code = 'SALES_HQ')
INSERT INTO department (company_id, code, name, parent_id, nas_folder)
SELECT c.id, v.code, v.name, hq.id, v.nas FROM c, hq, (VALUES
  ('PR',         '홍보팀',     '03.홍보팀'),
  ('SALES',      '영업팀',     '02.영업본부'),
  ('TECH_SALES', '기술영업팀', '06.기술영업팀')
) AS v(code, name, nas);

-- 다른 회사 부서 1개씩 (회사 간 분리 테스트용)
INSERT INTO department (company_id, code, name)
SELECT id, 'MGMT', '경영지원팀' FROM company WHERE code IN ('UDPSYS', 'SOGONG');

-- 가짜 사용자 (example.com)
INSERT INTO app_user (email, name, position, title) VALUES
  ('admin.test@example.com',  '테스트관리자', '과장', NULL),
  ('sales.test@example.com',  '테스트영업',   '대리', NULL),
  ('pr.test@example.com',     '테스트홍보',   '주임', NULL),
  ('udp.test@example.com',    '테스트유디',   '대리', NULL);

INSERT INTO user_membership (user_id, department_id)
SELECT u.id, d.id FROM app_user u
JOIN department d ON d.code = CASE u.email
    WHEN 'admin.test@example.com' THEN 'MGMT'
    WHEN 'sales.test@example.com' THEN 'SALES'
    WHEN 'pr.test@example.com'    THEN 'PR'
    WHEN 'udp.test@example.com'   THEN 'MGMT' END
JOIN company c ON c.id = d.company_id
  AND c.code = CASE WHEN u.email = 'udp.test@example.com' THEN 'UDPSYS' ELSE 'VISION' END;

INSERT INTO user_role (user_id, role_id)
SELECT u.id, r.id FROM app_user u, role r
WHERE (u.email = 'admin.test@example.com' AND r.code = 'master_admin')
   OR (u.email <> 'admin.test@example.com' AND r.code = 'member');

-- 가짜 거래처 · 사업
INSERT INTO organization (name, sub_unit, org_type) VALUES
  ('테스트시청', '안전총괄과', 'government'),
  ('테스트건설', NULL,         'partner');

INSERT INTO project (company_id, project_no, name, year, field, biz_type, case_code, delivery_mode,
                     client_org_id, owner_user_id, stage, nas_path)
SELECT c.id, v.no, v.name, 2026, v.field, v.biz, v.case_code, v.mode,
       (SELECT id FROM organization WHERE name = '테스트시청'),
       (SELECT id FROM app_user WHERE email = 'sales.test@example.com'),
       v.stage, NULL
FROM company c, (VALUES
  ('TEST-2026-001', '[테스트] 비상벨 설치 사업',      'telecom',  'procure_delivery', '3', 'install', 4),
  ('TEST-2026-002', '[테스트] 보안등 교체 공사',      'electric', 'construction',     '5', NULL,      1),
  ('TEST-2026-003', '[테스트] CCTV 유지보수 용역',    'telecom',  'service',          '2', NULL,      0)
) AS v(no, name, field, biz, case_code, mode, stage)
WHERE c.code = 'VISION';

-- 다른 회사 사업 1건 (company_id 분리 확인용)
INSERT INTO project (company_id, project_no, name, year, biz_type, stage)
SELECT id, 'TEST-UDP-001', '[테스트] 유디피시스 사업', 2026, 'delivery', 2 FROM company WHERE code = 'UDPSYS';

INSERT INTO work_request (company_id, process_code, entry, project_id, from_dept_id, to_dept_id,
                          requester_id, title, status)
SELECT p.company_id, 'DESIGN_REQ', 'A', p.id,
       (SELECT id FROM department WHERE code = 'SALES'),
       (SELECT id FROM department WHERE code = 'PR'),
       (SELECT id FROM app_user WHERE email = 'sales.test@example.com'),
       '[테스트] 안내판 시안 요청', 'requested'
FROM project p WHERE p.project_no = 'TEST-2026-001';

INSERT INTO worker_heartbeat (worker_id, last_seen_at, version) VALUES ('dev-pc', now(), 'dev');

COMMIT;
