-- V4 · 사업 ↔ NAS 폴더 연결 (영업본부 현황판 이식)
--
-- artifact 유형·상태 → 스키마 매핑 (spec §5)
--   유형: nap  -> biz_type 'delivery'
--         proc -> biz_type 'procure_delivery'
--         cons -> biz_type 'construction'
--         svc  -> biz_type 'service'
--         gen  -> biz_type 'construction' + case_code '2'   (확인 필요)
--   상태: lead -> stage 0 + status 'open'
--         run  -> status 'open' / 'delayed'
--         done -> status 'done'
--
-- project.basic_info (jsonb) 에 웹이 쓰는 키
--   folder_no   폴더 번호
--   dept        실수요부서
--   tag         폴더 꼬리표 (예: _정산완료(YYMMDD))
--   lead        true = 영업 중
--   docs        {"<단계>-<서류>": true}
--   owner_label 담당자 표시 이름
--
-- 새 표 권한은 V3 의 DEFAULT PRIVILEGES 로 vos_app 읽기·쓰기 / vos_worker·vos_backup 읽기가 자동 적용된다.
-- sync_state 는 명시적으로도 한 번 더 적어 둔다.

ALTER TABLE project
  ADD COLUMN folder_link    text NOT NULL DEFAULT 'pending'
      CONSTRAINT project_folder_link_chk CHECK (folder_link IN ('pending','linked','candidate')),
  ADD COLUMN folder_seen_at timestamptz,
  ADD COLUMN source         text
      CONSTRAINT project_source_chk CHECK (source IN ('web','folder')),
  ADD COLUMN contract_no    text,
  ADD COLUMN client_contact jsonb,
  ADD COLUMN candidate_path text;

-- 삭제된 사업은 폴더를 쥐지 않는다 (부분 유일 색인)
CREATE UNIQUE INDEX project_nas_path_uq ON project (nas_path)
  WHERE nas_path IS NOT NULL AND deleted_at IS NULL;

CREATE UNIQUE INDEX project_contract_no_uq ON project (contract_no)
  WHERE contract_no IS NOT NULL AND deleted_at IS NULL;

COMMENT ON COLUMN project.folder_link    IS '폴더 연결 상태: pending 대기 · linked 연결됨 · candidate 연결 후보(사람이 확인)';
COMMENT ON COLUMN project.folder_seen_at IS '동기화에서 이 폴더를 마지막으로 본 시각';
COMMENT ON COLUMN project.source         IS '사업이 만들어진 곳: web 화면 · folder 폴더 동기화';
COMMENT ON COLUMN project.contract_no    IS '납품요구번호/계약번호 (삭제되지 않은 사업 안에서 유일)';
COMMENT ON COLUMN project.client_contact IS '실수요부서 담당자 (화면에는 영업본부만)';
COMMENT ON COLUMN project.candidate_path IS '동기화 4단계가 제안한 연결 후보 폴더 경로';
COMMENT ON COLUMN project.stage IS '유형별 단계 목록(STG[type])의 0부터 번호 — web/src/lib/sales/rules.ts';

CREATE TABLE sync_state (
  source  text PRIMARY KEY,
  last_at timestamptz NOT NULL
);
COMMENT ON TABLE sync_state IS '외부 동기화 마지막 수신 시각 (같은 내용 재수신 시 무시: 멱등)';
GRANT SELECT, INSERT, UPDATE ON sync_state TO vos_app;
