-- V5: Supabase 웹 API(Data API) 차단.
-- Supabase 는 public 스키마의 새 테이블을 anon·authenticated·service_role 에 자동으로 전부 허용한다.
-- 공개 키(publishable key)만 있으면 누구나 웹 API 로 읽고 쓰고 지울 수 있게 되므로 그 권한을 모두 회수한다.
-- 우리 앱은 Postgres 로 직접(vos_app) 붙고 Supabase 웹 API 는 쓰지 않는다 (2026-12-02 결정).
-- 사내 Postgres 처럼 이 역할들이 없는 DB 에서는 아무것도 하지 않는다.
DO $$
DECLARE
  r text;
BEGIN
  FOREACH r IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
      EXECUTE format('REVOKE ALL ON ALL TABLES    IN SCHEMA public FROM %I', r);
      EXECUTE format('REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM %I', r);
      EXECUTE format('REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM %I', r);
      -- 앞으로 이 마이그레이션 계정이 만드는 테이블에도 자동 허용이 붙지 않게
      EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES    FROM %I', r);
      EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM %I', r);
      EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM %I', r);
    END IF;
  END LOOP;
END $$;
