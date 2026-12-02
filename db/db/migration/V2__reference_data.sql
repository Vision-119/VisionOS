-- V2 · 기준 데이터 (개발 PC와 사내 서버 모두 들어가는 실제 값)
-- 확인된 값만 넣는다. 부서는 이름·순서가 아직 확정되지 않아 db/seed/dev_seed.sql(개발용)에만 둔다.

INSERT INTO company (code, name, biz_reg_no) VALUES
  ('VISION', '(주)비전정보통신', '125-81-82504'),
  ('UDPSYS', '(주)유디피시스',   NULL),   -- 사업자등록번호 확인 필요
  ('SOGONG', '(주)소공',         NULL);   -- 사업자등록번호 확인 필요

INSERT INTO role (code, description) VALUES
  ('master_admin',     '마스터 관리자 — 전체 설정 · 사용자 등록 · 감사 기록 열람'),
  ('semi_admin',       '세미 관리자 — 지정된 회사·부서 범위 관리'),
  ('executive_viewer', '임원 보기 — 전사 현황 조회'),
  ('member',           '일반 직원');
