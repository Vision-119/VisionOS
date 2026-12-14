-- V6 · 영업기획팀 영업보고 (지자체 영업 방문 기록·계획) — 「VS영업기획 현황판」 artifact 의 visits 이식
--
-- artifact visits 문서 → 이 표
--   region  광역 (서울 … 제주, 전국)        org   기관명 (필수)
--   dept    방문 부서                       date  방문일 (YYYY-MM-DD, 없으면 NULL)
--   status  완료 · 못만남 · 계획 · 확정       react 호응도 ○ △ × -
--   pos/name/tel/email  만난(만날) 사람      memo  면담 내용 / 사전조사 메모
--   next    다음 할 일 (줄마다 한 항목)       note  비고
--   by/at, ub/ua  작성자·작성 시각 / 수정자·수정 시각
--   src     artifact 밖(엑셀)에서 들어온 기록 표시
--
-- 담당자 이름·연락처·메일은 개인정보: 앱(vos_app)만 읽고 쓴다. 권한은 V3 DEFAULT PRIVILEGES 로 자동 적용.

CREATE TABLE sales_visit (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  region        text,
  org           text NOT NULL CHECK (length(btrim(org)) > 0),
  dept          text,
  visit_date    date,
  status        text NOT NULL DEFAULT '완료' CHECK (status IN ('완료','못만남','계획','확정')),
  react         text CHECK (react IN ('○','△','×','-')),
  contact_pos   text,
  contact_name  text,
  contact_tel   text,
  contact_email text,
  memo          text,
  next_action   text,
  note          text,
  source        text NOT NULL DEFAULT 'web' CHECK (source IN ('web','excel','artifact')),
  created_by    uuid REFERENCES app_user(id),
  updated_by    uuid REFERENCES app_user(id),
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  deleted_at    timestamptz
);

CREATE INDEX sales_visit_date_idx   ON sales_visit (visit_date) WHERE deleted_at IS NULL;
CREATE INDEX sales_visit_status_idx ON sales_visit (status)     WHERE deleted_at IS NULL;
CREATE INDEX sales_visit_org_idx    ON sales_visit USING gin (org gin_trgm_ops);

-- 기관별 영업 단계. 방문 기록은 지우지 않고 계속 쌓고(한 번 방문 = 한 줄), 계약이 되면 기관 단계를 '계약'으로 닫는다.
-- 기관은 (광역, 기관명) 으로 찾는다. 기관명은 공백을 뺀 값으로 비교한다 (org_key).
CREATE TABLE sales_target (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  region        text NOT NULL DEFAULT '',
  org_key       text NOT NULL CHECK (length(org_key) > 0),
  stage         text NOT NULL DEFAULT '영업중' CHECK (stage IN ('영업중','계약','중단')),
  stage_note    text,
  stage_date    date,
  updated_by    uuid REFERENCES app_user(id),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (region, org_key)
);
