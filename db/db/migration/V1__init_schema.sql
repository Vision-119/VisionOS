-- =====================================================================
-- V1 · 비전정보통신 사내 플랫폼(VISION OS) · DB 스키마 v0 (41개 테이블)
-- 원본: process-platform/DB_스키마_v0.sql (2026-11-14)
-- 변경(2026-12-01): 배포 대상 Supabase → 사내 PostgreSQL 17 + pgvector, Flyway 마이그레이션으로 관리.
--   표 내용은 v0와 같음. 이 파일은 한 번 적용되면 절대 고치지 않는다 — 바꿀 것은 V4__..., V5__... 새 파일로.
-- 원칙
--   1. 원본 파일은 NAS에 그대로 둔다. DB는 "색인 + 업무 기록"만 가진다.
--   2. 모든 업무 테이블에 company_id (비전 / 유디피시스 / 소공).
--   3. 기준 키는 사업(project)과 제품(product). 팀이 아니라 프로세스에 권한을 준다.
--   4. 삭제하지 않는다: deleted_at(soft delete) + audit_log.
-- =====================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- ---------------------------------------------------------------------
-- 1. 조직 · 사람 · 권한
-- ---------------------------------------------------------------------
CREATE TABLE company (
  id            smallserial PRIMARY KEY,
  code          text UNIQUE NOT NULL,          -- 'VISION' | 'UDPSYS' | 'SOGONG'
  name          text NOT NULL,                 -- (주)비전정보통신 ...
  biz_reg_no    text,                          -- 사업자등록번호
  nas_root      text,                          -- \\NAS\... 회사별 서버 루트
  created_at    timestamptz DEFAULT now()
);

CREATE TABLE department (
  id            serial PRIMARY KEY,
  company_id    smallint REFERENCES company(id),
  code          text NOT NULL,                 -- SALES, TECH_SALES, PR, PROD, MGMT, RND, DESIGN_SUP
  name          text NOT NULL,                 -- 영업본부, 기술영업본부, 홍보팀 ...
  parent_id     int REFERENCES department(id), -- 기술영업·홍보 → 영업본부 하위 화면
  nas_folder    text,                          -- 02.영업본부 ...
  UNIQUE (company_id, code)
);

CREATE TABLE app_user (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entra_oid     text UNIQUE,                   -- Microsoft 365 로그인 ID
  email         text UNIQUE NOT NULL,
  name          text NOT NULL,
  position      text,                          -- 직급 (주임, 과장, 부장 ...)
  title         text,                          -- 직책 (팀장, 본부장 ...)
  telegram_chat_id bigint,                     -- 개인 알림용
  status        text NOT NULL DEFAULT 'active' CHECK (status IN ('active','leave','retired')),
  joined_on     date,
  left_on       date,
  created_at    timestamptz DEFAULT now()
);

CREATE TABLE user_membership (                -- 한 사람이 여러 부서·회사에 속할 수 있음
  user_id       uuid REFERENCES app_user(id),
  department_id int  REFERENCES department(id),
  is_primary    boolean DEFAULT true,
  PRIMARY KEY (user_id, department_id)
);

CREATE TABLE role (                            -- master_admin, semi_admin, executive_viewer, member
  id            serial PRIMARY KEY,
  code          text UNIQUE NOT NULL,
  description   text
);

CREATE TABLE user_role (
  id            serial PRIMARY KEY,
  user_id       uuid NOT NULL REFERENCES app_user(id),
  role_id       int  NOT NULL REFERENCES role(id),
  scope_company smallint REFERENCES company(id),      -- NULL = 전체
  scope_department int  REFERENCES department(id),    -- NULL = 전체, 세미 관리자 범위
  UNIQUE NULLS NOT DISTINCT (user_id, role_id, scope_company, scope_department)
);

CREATE TABLE process_permission (              -- "팀이 아니라 프로세스에 권한" (최 팀장 원칙)
  user_id       uuid REFERENCES app_user(id),
  process_code  text NOT NULL,                 -- PURCHASE_REQ, SHIP_REQ, DESIGN_REQ, DEV_REQ ...
  can_request   boolean DEFAULT true,
  can_handle    boolean DEFAULT false,
  PRIMARY KEY (user_id, process_code)
);

-- ---------------------------------------------------------------------
-- 2. 거래처 (발주처 · 수요기관 · 협력업체 · 공급업체)
-- ---------------------------------------------------------------------
CREATE TABLE organization (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name          text NOT NULL,                 -- 평택시청
  sub_unit      text,                          -- 생태하천과
  org_type      text NOT NULL CHECK (org_type IN ('government','public','private','partner','supplier','agency')),
  biz_reg_no    text,
  g2b_org_code  text,                          -- 나라장터 수요기관 코드
  address       text,
  note          text,
  created_at    timestamptz DEFAULT now()
);
CREATE INDEX ON organization USING gin (name gin_trgm_ops);

CREATE TABLE contact (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid REFERENCES organization(id),
  name          text, role text, phone text, email text,   -- 개인정보: 접근 제한
  created_at    timestamptz DEFAULT now()
);

-- ---------------------------------------------------------------------
-- 3. 제품 (연구소가 주인, 홍보·영업은 조회)
-- ---------------------------------------------------------------------
CREATE TABLE product_family (                  -- 카메라, 녹화기, 비상벨, 안내판, 전광판, 보안등, 네트워크, 특수·기둥, 출입통제, 세트
  id            serial PRIMARY KEY,
  code_prefix   text UNIQUE NOT NULL,          -- VSC, VSN, VSE, VS-E300, VSD, VSL, VSP, VSS, VSAC, VSM
  name          text NOT NULL,
  spec_template jsonb,                         -- 제품군별 사양 항목 (TVD = 열화상 항목 추가 등)
  survey_owner_dept int REFERENCES department(id)  -- 현장실사 담당 (영업 / 기술영업)
);

CREATE TABLE product (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id    smallint REFERENCES company(id),
  family_id     int REFERENCES product_family(id),
  model_code    text UNIQUE NOT NULL,          -- VSC-SD2036BNK-S
  name          text NOT NULL,
  market        text CHECK (market IN ('gov','civil','both')),   -- VS=관급, V=민수
  status        text NOT NULL DEFAULT 'active' CHECK (status IN ('dev','active','discontinued')),
  parsed_code   jsonb,                         -- 모델명 규칙 해석: {type:'SD', mp:2, zoom:36, conn:'N', module:'K', ai:true}
  specs         jsonb,                         -- 세부 규격 (39개 항목 등)
  g2b_item_name text,                          -- 나라장터 등록 품명
  g2b_ident_no  text,                          -- 조달 식별번호
  nas_folder    text,                          -- 01.공용자료\02.업무자료\01. 제품정보\...
  catalog_file  text,
  firmware_ver  text,
  successor_id  uuid REFERENCES product(id),   -- 단종 → 대체 모델
  created_at    timestamptz DEFAULT now(),
  updated_at    timestamptz DEFAULT now()
);

CREATE TABLE certification (                   -- KC, TTA, KS, 고효율, MAS, 직접생산확인, 혁신제품 ...
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id    smallint REFERENCES company(id),
  product_id    uuid REFERENCES product(id),   -- NULL = 회사 단위 (직생 등)
  cert_type     text NOT NULL,
  cert_no       text,
  issued_on     date,
  expires_on    date,                          -- 만료 알림 D-60 / D-30
  file_path     text,
  owner_user_id uuid REFERENCES app_user(id)
);
CREATE INDEX ON certification (expires_on);

CREATE TABLE material (                        -- 자재 · 부품 (생산팀 품번)
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  part_no       text UNIQUE NOT NULL,
  name          text NOT NULL,
  spec          text,
  unit          text DEFAULT 'EA',
  default_supplier_id uuid REFERENCES organization(id)
);

CREATE TABLE bom_line (
  product_id    uuid REFERENCES product(id),
  material_id   uuid REFERENCES material(id),
  qty           numeric NOT NULL,
  process_step  text,                          -- 공정 A/B/C (MES 확장 대비)
  PRIMARY KEY (product_id, material_id, process_step)
);

CREATE TABLE stock (                           -- v1.5 생산팀
  material_id   uuid REFERENCES material(id),
  warehouse     text NOT NULL,
  qty           numeric NOT NULL DEFAULT 0,
  updated_at    timestamptz DEFAULT now(),
  PRIMARY KEY (material_id, warehouse)
);

-- ---------------------------------------------------------------------
-- 4. 사업 (프로젝트) — 영업본부의 핵심
-- ---------------------------------------------------------------------
CREATE TABLE project (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id    smallint REFERENCES company(id),
  project_no    text UNIQUE,                   -- 사업 번호 (예: 2026-T-A-0123) — 같은 사업 여러 분납서를 묶는 키
  parent_id     uuid REFERENCES project(id),   -- 7억 사업 = 상위 1 + 분납서 4 + 공사 1
  name          text NOT NULL,                 -- 사업명
  year          smallint NOT NULL,
  field         text CHECK (field IN ('telecom','electric')),          -- 통신공사 / 전기공사
  biz_type      text NOT NULL CHECK (biz_type IN ('delivery','procure_delivery','construction','service')),  -- 납품/조달납품/공사/용역
  case_code     text CHECK (case_code IN ('1','2','3','4','5','6')),  -- O-02 6가지 경우
  delivery_mode text CHECK (delivery_mode IN ('install','dropoff')),  -- 현장설치도 / 납품장소 하차도
  contract_form text,                          -- 발주서, 분납서, 공사계약서, 수의계약 ...
  client_org_id uuid REFERENCES organization(id),
  partner_org_id uuid REFERENCES organization(id),  -- 협력(시공)업체
  owner_user_id uuid REFERENCES app_user(id),  -- 담당
  stage         smallint NOT NULL DEFAULT 0,   -- 0 영업·준비 1 접수 2 시안 3 출고요청 4 검수·납품계 5 대금청구 6 입금완료 7 정산완료 (보드 규칙)
  stage_source  text,                          -- 어떤 파일/폴더로 판정했는지
  status        text NOT NULL DEFAULT 'open' CHECK (status IN ('open','delayed','done','dropped')),
  delay_reason  text,
  contract_amount numeric(14,0),
  contract_date date,
  start_date    date,                          -- 착수/착공
  due_date      date,                          -- 납품기한/준공기한
  completed_date date,
  paid_date     date,
  settled_date  date,
  basic_info    jsonb NOT NULL DEFAULT '{}',   -- "기본정보" 한 장 — 모든 서류 생성의 입력 (양 과장 요청)
  nas_path      text,                          -- \\NAS\02.영업본부\2026년 통신공사\A. 납품\평택시청\01. ...
  created_at    timestamptz DEFAULT now(),
  updated_at    timestamptz DEFAULT now(),
  deleted_at    timestamptz
);
CREATE INDEX ON project (company_id, year, biz_type, stage);
CREATE INDEX ON project USING gin (name gin_trgm_ops);

CREATE TABLE project_member (
  project_id    uuid REFERENCES project(id),
  user_id       uuid REFERENCES app_user(id),
  role          text,                          -- 담당, 현장대리인, 시안, 생산, 설치 ...
  PRIMARY KEY (project_id, user_id, role)
);

CREATE TABLE project_item (                    -- 분납서/계약 품목
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id    uuid REFERENCES project(id),
  product_id    uuid REFERENCES product(id),
  description   text,
  qty           numeric NOT NULL,
  unit_price    numeric(14,0),
  site_label    text                           -- 개소
);

CREATE TABLE project_site (                    -- 현장 · 개소 (실사 · 설치 · AS 이력)
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id    uuid REFERENCES project(id),
  label         text,                          -- 1번 개소
  address       text,
  lat           double precision, lng double precision,
  ip_info       jsonb                          -- IP 대장 (접근 제한)
);

CREATE TABLE project_event (                   -- 진행 이력 (보드의 "최근 폴더 변경" + 사람 코멘트)
  id            bigserial PRIMARY KEY,
  project_id    uuid REFERENCES project(id),
  at            timestamptz DEFAULT now(),
  actor_user_id uuid REFERENCES app_user(id),  -- NULL = 시스템
  kind          text NOT NULL,                 -- stage_change, file_added, comment, telegram, mail_linked, g2b_update
  payload       jsonb
);

-- ---------------------------------------------------------------------
-- 5. 조달 (나라장터)
-- ---------------------------------------------------------------------
CREATE TABLE g2b_record (                      -- OpenAPI + Watch 확장으로 들어온 원자료
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id    smallint REFERENCES company(id),
  record_type   text NOT NULL,                 -- delivery_request(납품요구), contract, payment(대금지급), item
  g2b_no        text NOT NULL,                 -- 계약납품요구번호 / 대금지급번호
  source        text NOT NULL CHECK (source IN ('openapi','watch_ext','manual')),
  org_name      text, org_dept text,
  amount        numeric(14,0),
  delay_days    int,
  raw           jsonb NOT NULL,
  project_id    uuid REFERENCES project(id),   -- 매칭되면 연결
  fetched_at    timestamptz DEFAULT now(),
  UNIQUE (record_type, g2b_no)
);

-- ---------------------------------------------------------------------
-- 6. 파일 색인 · 문서 · 검색
-- ---------------------------------------------------------------------
CREATE TABLE file_entry (                      -- NAS 전체 색인 (ServerSearch 대체, 사진 포함)
  id            bigserial PRIMARY KEY,
  company_id    smallint REFERENCES company(id),
  path          text UNIQUE NOT NULL,          -- NAS 기준 경로 (드라이브 문자 없음)
  is_dir        boolean NOT NULL,
  name          text NOT NULL,
  ext           text,
  size_bytes    bigint,
  modified_at   timestamptz,
  sha1          text,                          -- 중복 탐지 (서식 4곳 중복 등)
  -- 경로에서 뽑은 분류 (ServerSearch Analyze 규칙)
  year          smallint, category text, org_path text, project_name text,
  project_id    uuid REFERENCES project(id),
  sensitivity   text NOT NULL DEFAULT 'normal' CHECK (sensitivity IN ('normal','restricted','secret')),  -- 원가·수수료·단가·마진·급여
  seen_at       timestamptz DEFAULT now(),     -- 마지막 스캔에서 확인
  gone_at       timestamptz                    -- 스캔에서 사라짐 (삭제/이동)
);
CREATE INDEX ON file_entry USING gin (name gin_trgm_ops);
CREATE INDEX ON file_entry (project_id);
CREATE INDEX ON file_entry (year, category);

CREATE TABLE document (                        -- 업무적으로 의미 있는 파일 (분납서, 착수계, 납품계 ...)
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  file_id       bigint REFERENCES file_entry(id),
  project_id    uuid REFERENCES project(id),
  doc_type      text NOT NULL,                 -- 분할납품요구서, 계약서, 착수계, 출고요청서, 납품계, 준공계, 검사검수요청서, 세금계산서, 정산서, 사진대지, 점검보고서 ...
  stage         smallint,                      -- 어느 단계의 근거 서류인지
  doc_date      date,
  extracted     jsonb,                         -- OCR/파싱 결과 (금액, 번호, 기한 ...)
  generated_by  text,                          -- NULL=사람, 'skill:/서류생성@v3'
  template_id   uuid,
  version       int DEFAULT 1,
  created_at    timestamptz DEFAULT now()
);

CREATE TABLE doc_template (                    -- 03.서식자료 / 폴더_서식 정리본
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  doc_type      text NOT NULL,
  biz_type      text,                          -- 유형별 서식 차이
  client_variant text,                         -- 경기도시공사 등 발주처 전용 서식
  file_path     text NOT NULL,                 -- 자동화\templates\...
  fields        jsonb NOT NULL,                -- basic_info 키 → 셀/필드 매핑
  version       int NOT NULL DEFAULT 1,
  active        boolean DEFAULT true
);

CREATE TABLE doc_chunk (                       -- RAG: 텍스트 문서만 (사진·DWG 제외)
  id            bigserial PRIMARY KEY,
  document_id   uuid REFERENCES document(id),
  file_id       bigint REFERENCES file_entry(id),
  chunk_no      int NOT NULL,
  content       text NOT NULL,
  embedding     vector(1024),                  -- 임베딩 모델 차원에 맞춤
  tsv           tsvector
);
CREATE INDEX ON doc_chunk USING hnsw (embedding vector_cosine_ops);
CREATE INDEX ON doc_chunk USING gin (tsv);

-- ---------------------------------------------------------------------
-- 7. 요청 (부서 간 공통 골격: 요청 → 접수 → 진행 → 완료 / 지연)
-- ---------------------------------------------------------------------
CREATE TABLE work_request (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id    smallint REFERENCES company(id),
  process_code  text NOT NULL,                 -- DESIGN_REQ(시안), SHIP_REQ(출고), DEV_REQ(연동개발), PURCHASE_REQ(구매), INVOICE_REQ(계산서), AS_REQ, SAMPLE_REQ ...
  entry         char(1) CHECK (entry IN ('A','B','C')),   -- 입구: A 사업 · B 샘플 · C 연구소/대표 지시
  project_id    uuid REFERENCES project(id),
  from_dept_id  int REFERENCES department(id),
  to_dept_id    int REFERENCES department(id),
  requester_id  uuid REFERENCES app_user(id),
  assignee_id   uuid REFERENCES app_user(id),
  title         text NOT NULL,
  detail        jsonb,                         -- 수량, 출고일, 수요기관, 관리번호 ...
  status        text NOT NULL DEFAULT 'requested' CHECK (status IN ('requested','accepted','in_progress','done','delayed','cancelled')),
  delay_reason  text,
  due_date      date,
  created_at    timestamptz DEFAULT now(),
  updated_at    timestamptz DEFAULT now()
);

CREATE TABLE request_attachment (
  request_id    uuid REFERENCES work_request(id),
  file_id       bigint REFERENCES file_entry(id),
  PRIMARY KEY (request_id, file_id)
);

-- 홍보팀 시안 이력 (관리번호)
CREATE TABLE design_issue (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid REFERENCES organization(id),   -- 지자체별 규칙
  mgmt_no       text NOT NULL,                 -- 관리번호
  project_id    uuid REFERENCES project(id),
  request_id    uuid REFERENCES work_request(id),
  issued_to     uuid REFERENCES app_user(id),
  issued_at     timestamptz DEFAULT now(),
  file_id       bigint REFERENCES file_entry(id),
  version       int DEFAULT 1,
  UNIQUE (organization_id, mgmt_no, version)
);

-- ---------------------------------------------------------------------
-- 8. 돈 (경영지원 · v2에서 확장)
-- ---------------------------------------------------------------------
CREATE TABLE purchase_order (                  -- 발주대장
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id    smallint REFERENCES company(id),
  po_no         text,
  supplier_id   uuid REFERENCES organization(id),
  project_id    uuid REFERENCES project(id),
  request_id    uuid REFERENCES work_request(id),
  ordered_on    date, expected_on date, received_on date,
  pay_due_on    date, paid_on date,            -- 수요일 지급 주기
  amount        numeric(14,0),
  lines         jsonb,
  source_file_id bigint REFERENCES file_entry(id)
);

CREATE TABLE invoice (                         -- 세금계산서 (매출/매입)
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id    smallint REFERENCES company(id),
  direction     text CHECK (direction IN ('sales','purchase')),
  nts_no        text UNIQUE,                   -- 국세청 승인번호
  counterparty_id uuid REFERENCES organization(id),
  project_id    uuid REFERENCES project(id),
  issued_on     date,
  supply_amount numeric(14,0), tax_amount numeric(14,0),
  file_id       bigint REFERENCES file_entry(id)
);

CREATE TABLE payment (                         -- 입금/출금 (권한: 경영지원 + 요약만 공유)
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id    smallint REFERENCES company(id),
  direction     text CHECK (direction IN ('in','out')),
  paid_on       date NOT NULL,
  amount        numeric(14,0) NOT NULL,
  counterparty  text,
  project_id    uuid REFERENCES project(id),
  invoice_id    uuid REFERENCES invoice(id),
  memo          text
);

-- ---------------------------------------------------------------------
-- 9. 개인 · 소통
-- ---------------------------------------------------------------------
CREATE TABLE daily_report (                    -- 일일업무보고 (주간 요약의 원천)
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid REFERENCES app_user(id),
  report_date   date NOT NULL,
  items         jsonb NOT NULL,                -- [{업무명, 카테고리, 진척도, 상태, 마감일, project_id}]
  source        text,                          -- web, sharepoint, telegram
  UNIQUE (user_id, report_date)
);

CREATE TABLE calendar_event (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid REFERENCES app_user(id),
  project_id    uuid REFERENCES project(id),
  kind          text,                          -- 연차, 출장, 외근, 회의, 납기, 출고 ...
  starts_at     timestamptz NOT NULL, ends_at timestamptz,
  title         text NOT NULL,
  external_id   text,                          -- M365 / Jira 원본 ID
  source        text
);

CREATE TABLE meeting (                         -- 회의 녹음 · 전사 · 요약
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title         text, held_at timestamptz,
  project_id    uuid REFERENCES project(id),
  audio_file_id bigint REFERENCES file_entry(id),
  transcript    jsonb,                         -- [{speaker, t, text}]
  summary       text,
  decisions     jsonb, action_items jsonb,     -- [{what, owner, due}]
  created_by    uuid REFERENCES app_user(id)
);

CREATE TABLE chat_message (                    -- 텔레그램 수집 (방별 요약용)
  id            bigserial PRIMARY KEY,
  channel       text NOT NULL,                 -- telegram
  room_id       bigint NOT NULL, room_name text,
  message_id    bigint NOT NULL,
  sender        text, sent_at timestamptz,
  text          text,
  file_id       bigint REFERENCES file_entry(id),  -- 사진은 NAS로 저장 후 연결
  project_id    uuid REFERENCES project(id),
  UNIQUE (channel, room_id, message_id)
);

CREATE TABLE notification (
  id            bigserial PRIMARY KEY,
  user_id       uuid REFERENCES app_user(id),
  level         text CHECK (level IN ('urgent','check','info')),   -- 🔴 🟡 🟢 (info는 하루 요약으로 묶음)
  title         text, body text, link text,
  channel       text DEFAULT 'telegram',
  sent_at       timestamptz, read_at timestamptz
);

-- ---------------------------------------------------------------------
-- 10. 관리 · 감사
-- ---------------------------------------------------------------------
CREATE TABLE server_source (                   -- "서버 변경" 관리 화면
  id            serial PRIMARY KEY,
  company_id    smallint REFERENCES company(id),
  label         text NOT NULL,                 -- 비전 NAS / 유디피시스 NAS / 소공 NAS
  protocol      text CHECK (protocol IN ('smb','webdav','synology_api','local')),
  root          text NOT NULL,
  read_only     boolean DEFAULT true,
  include_globs text[], exclude_globs text[],  -- #recycle, ~$*, Thumbs.db, 개인폴더 제외 등
  scan_every_min int DEFAULT 5,
  last_scan_at  timestamptz,
  active        boolean DEFAULT true
);

CREATE TABLE audit_log (
  id            bigserial PRIMARY KEY,
  at            timestamptz DEFAULT now(),
  user_id       uuid REFERENCES app_user(id),
  action        text NOT NULL,                 -- view, search, create, update, status_fix, generate, download
  target_table  text, target_id text,
  detail        jsonb,
  ip            inet
);

CREATE TABLE job (                             -- 웹 → 사내 Python 워커 작업 큐 (D5)
  id            bigserial PRIMARY KEY,
  kind          text NOT NULL,                 -- scan, extract, generate_doc, preview, ingest_nas_log ...
  payload       jsonb NOT NULL,
  status        text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','running','done','failed')),
  result        jsonb, error text,
  requested_by  uuid REFERENCES app_user(id),
  created_at    timestamptz DEFAULT now(),
  started_at    timestamptz, finished_at timestamptz
);
CREATE INDEX ON job (status, created_at);

CREATE TABLE worker_heartbeat (                -- 워커 생존 확인 → 웹에 "작업 서버 꺼짐" 표시
  worker_id     text PRIMARY KEY,
  last_seen_at  timestamptz NOT NULL,
  version       text
);

CREATE TABLE ai_job (                          -- Claude 호출 기록 (비용 · 오류 추적)
  id            bigserial PRIMARY KEY,
  at            timestamptz DEFAULT now(),
  user_id       uuid REFERENCES app_user(id),
  skill         text,                          -- /서류생성, /자료찾기 ...
  model         text, input_tokens int, output_tokens int,
  status        text, error text
);
