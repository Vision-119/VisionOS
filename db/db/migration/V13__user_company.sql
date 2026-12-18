-- V13 · 직원의 회사(비전정보통신 · 소공 · 유디피시스)를 app_user 에 바로 둔다 (2026-12-16)
--
-- 지금까지 회사는 「주 소속 부서(user_membership.is_primary) → department.company_id」로만 알 수 있었다.
-- 직원 명부·조직도·권한에서 바로 쓰도록 app_user.company_id 를 둔다.
--
-- 두 곳이 어긋나지 않게: 주 소속이 생기거나 바뀌면 트리거가 그 부서의 회사로 company_id 를 맞춘다
-- (앱 /admin/users · tools/staff-import · 직접 SQL 어느 쪽이든). 주 소속을 빼도 회사는 그대로 둔다
-- — 소속 없이 회사만 정해 둔 사람도 있을 수 있으므로. 기술용 계정(is_system)은 비워 둔다.

ALTER TABLE app_user ADD COLUMN company_id smallint REFERENCES company(id);
COMMENT ON COLUMN app_user.company_id IS
  '소속 회사 (company: VISION·SOGONG·UDPSYS). 주 소속 부서가 정해지면 트리거가 그 부서의 회사로 맞춤';
CREATE INDEX app_user_company_idx ON app_user (company_id);

-- 1. 지금 주 소속이 있는 사람은 그 부서의 회사로 채운다.
UPDATE app_user u
   SET company_id = d.company_id
  FROM user_membership m
  JOIN department d ON d.id = m.department_id
 WHERE m.user_id = u.id AND m.is_primary;

-- 2. 앞으로: 주 소속이 생기거나 바뀌면 회사도 따라간다.
CREATE FUNCTION app_user_company_from_primary() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.is_primary THEN
    UPDATE app_user u
       SET company_id = d.company_id
      FROM department d
     WHERE d.id = NEW.department_id
       AND u.id = NEW.user_id
       AND u.company_id IS DISTINCT FROM d.company_id;
  END IF;
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION app_user_company_from_primary() FROM PUBLIC;

CREATE TRIGGER user_membership_sets_company
  AFTER INSERT OR UPDATE OF department_id, is_primary ON user_membership
  FOR EACH ROW EXECUTE FUNCTION app_user_company_from_primary();
