-- V10 · 권한 등급을 app_user.access_level 한 칸으로 모은다, 직책(title) 칸 삭제 (2026-12-14 결정)
--
-- access_level:
--   super_admin  수퍼관리자 — 관리자 일 전부 + 다른 사람의 권한 등급(관리자·수퍼관리자) 바꾸기
--   admin        관리자     — 관리자 모드, 직원 추가·소속·휴직/퇴사·비밀번호 초기화 (팀장·멤버만)
--   leader       팀장       — 소속 부서의 팀장 (영업본부면 본부장)
--   member       멤버       — 팀원
-- 예전에는 관리자 = user_role 의 master_admin, 팀장 = user_membership.is_leader 로 나뉘어 있었다.
-- 이제 권한 판단은 access_level 만 본다. 옛 값은 아래에서 옮기고, 옮긴 뒤 지운다.
--
-- position = 직급 (주임·과장·부장·전무·대표이사 …). title(직책)은 직급과 같은 값이 겹쳐 들어가
-- 헷갈리므로 없앤다. 팀장·본부장 같은 자리는 access_level 과 소속으로 나타낸다.

ALTER TABLE app_user
  ADD COLUMN access_level text NOT NULL DEFAULT 'member'
    CHECK (access_level IN ('super_admin', 'admin', 'leader', 'member'));

COMMENT ON COLUMN app_user.access_level IS '권한 등급: super_admin 수퍼관리자 · admin 관리자 · leader 팀장 · member 멤버';
COMMENT ON COLUMN app_user.position IS '직급 (주임 · 과장 · 부장 · 전무 · 대표이사 …)';

-- 옛 값 옮기기: 관리자였던 사람은 모두 수퍼관리자로 (지금 할 수 있는 일을 잃지 않게). 그다음 팀장.
UPDATE app_user u SET access_level = 'super_admin'
 WHERE EXISTS (SELECT 1 FROM user_role ur JOIN role r ON r.id = ur.role_id
                WHERE ur.user_id = u.id AND r.code = 'master_admin');
UPDATE app_user u SET access_level = 'leader'
 WHERE u.access_level = 'member'
   AND EXISTS (SELECT 1 FROM user_membership m WHERE m.user_id = u.id AND m.is_primary AND m.is_leader);

-- 옛 표시 지우기 (두 곳에 남아 있으면 어느 쪽이 맞는지 헷갈린다).
DELETE FROM user_role WHERE role_id = (SELECT id FROM role WHERE code = 'master_admin');
ALTER TABLE user_membership DROP COLUMN is_leader;

-- 직급(position)이 비어 있고 직책(title)에만 값이 있으면 지우기 전에 직급으로 옮긴다
UPDATE app_user SET position = title WHERE position IS NULL AND title IS NOT NULL;
ALTER TABLE app_user DROP COLUMN title;

CREATE INDEX app_user_access_level_idx ON app_user (access_level) WHERE access_level IN ('super_admin', 'admin');
