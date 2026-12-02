-- V3 · DB 계정별 최소 권한 (D14)
-- 계정은 db/init/01_roles.sh 가 만든다 (비밀번호는 .env).
--   vos_app    = Spring Boot 앱: 읽기 · 쓰기 · 수정, DELETE 금지(삭제 대신 deleted_at). audit_log는 추가만.
--   vos_worker = Python 작업 서버: 색인(file_entry·document·doc_chunk)·작업 큐(job)·heartbeat 쓰기, 나머지는 읽기.
--   vos_backup = 백업(pg_dump): 읽기만.
-- 앞으로 만드는 표에도 DEFAULT PRIVILEGES 로 기본 규칙(앱 읽기·쓰기, 워커·백업 읽기)이 자동 적용된다.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'vos_app')
     OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'vos_worker')
     OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'vos_backup') THEN
    RAISE EXCEPTION 'vos_app / vos_worker / vos_backup 계정이 없습니다. db/init/01_roles.sh 가 실행됐는지 확인하세요.';
  END IF;
  EXECUTE format('GRANT CONNECT ON DATABASE %I TO vos_app, vos_worker, vos_backup', current_database());
END $$;

GRANT USAGE ON SCHEMA public TO vos_app, vos_worker, vos_backup;

-- 앱: 읽기 · 추가 · 수정 (DELETE 없음)
GRANT SELECT, INSERT, UPDATE ON ALL TABLES IN SCHEMA public TO vos_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO vos_app;
-- 감사 기록은 고치지 못하게: 추가 · 조회만
REVOKE UPDATE ON audit_log FROM vos_app;
-- 연결 표(소속·역할·첨부)는 빼기가 필요 → 이 표들만 DELETE 허용
GRANT DELETE ON user_membership, user_role, process_permission, project_member, request_attachment TO vos_app;

-- 워커: 전부 읽기 + 자기 일만 쓰기
GRANT SELECT ON ALL TABLES IN SCHEMA public TO vos_worker;
GRANT INSERT, UPDATE ON file_entry, document, doc_chunk, job, worker_heartbeat, project_event, notification, g2b_record TO vos_worker;
GRANT INSERT ON audit_log TO vos_worker;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO vos_worker;

-- 백업: 읽기만
GRANT SELECT ON ALL TABLES IN SCHEMA public TO vos_backup;
GRANT SELECT ON ALL SEQUENCES IN SCHEMA public TO vos_backup;

-- 앞으로 생길 표 (마이그레이션은 관리자 계정이 실행하므로 그 계정 기준)
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE ON TABLES TO vos_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO vos_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO vos_worker, vos_backup;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO vos_worker, vos_backup;
