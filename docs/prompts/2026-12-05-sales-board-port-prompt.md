# 프롬프트 — VS 영업본부 현황판을 VISION OS 웹(실데이터)으로 옮기기

> 사용법: `vision119-os` 저장소 루트에서 Claude Code를 열고 아래 「프롬프트 본문」 전체를 붙여 넣는다.
> 작성 2026-12-05 · 결정 근거: 이 문서 맨 아래 「결정 기록」.

---

## 프롬프트 본문

너는 VISION OS(비전정보통신 사내 업무 포털) 저장소에서 일한다. 지금 claude.ai artifact로 쓰고 있는 「VS 영업본부 현황판」을 **웹 포털 안의 실제 화면**으로 옮긴다. 데이터가 새로고침해도 남고, 모든 직원이 같은 데이터를 보도록 만든다.

### 0. 먼저 읽을 것 (읽기 전에 코드를 쓰지 말 것)
1. `web/AGENTS.md` — 이 Next.js 16은 학습 데이터와 다르다. `node_modules/next/dist/docs/`를 확인한다.
2. `README.md`, `docs/knowledge-base/INDEX.md`, `docs/knowledge-base/topics/infra/service-split.md`
3. `db/db/migration/V1__init_schema.sql` — 특히 `project`, `project_event`, `organization`, `app_user`, `audit_log`
4. `web/src/lib/menu.ts`, `org.ts`, `permissions.ts`, `db.ts`, `web/src/app/(main)/(dept)/sales/**`
5. **참고 원본:** `docs/reference/sales-board-artifact/index.html` — artifact의 HTML(실제 사업 데이터는 지움). 화면 구성, 단계·서류 규칙(`TYPES`, `TABS`, `STG`, `LEAD`), 분납서 파서(`pdfText`, `joinItems`, `parseContract`, `ymd`), Z: 동기화 매칭(`zApply`, `zUpd`, `zNew`)이 여기 있다.
6. 기존 보드 해설: `../비전_영업관리보드_소스해설_v1.0/00_README.md` (폴더 열기 방식 3장, 단계 판정 4-3).

### 1. 목표 (파일럿, 2027-01 중순 영업본부 3~4명)
직원이 브라우저에서 **사업을 찾고, 열고, 등록**한다. 영업관리보드처럼 매일 일하는 화면이 된다.

### 2. 이번 범위 (v0)
1. **현황판 화면**을 영업본부 메뉴(`lib/menu.ts`에서 맞는 자리, 없으면 `/sales/projects`)에 만든다. artifact와 같은 구성:
   - 유형 탭(납품 · 공사 · 용역 · 일반공사), 상태 구분(진행 · 영업 중 · 완료), 검색, 발주처별 묶음 목록, KPI 띠
   - 사업 상세: 단계 흐름, 단계별 서류 체크(폴더에서 판정된 것), 진행 이력(`project_event`), 코멘트 쓰기
   - 폴더 열기: ① 경로 복사(드라이브 글자 설정 반영) ② `visionfolder:` 프로토콜 링크(도우미 설치 PC). 서버가 탐색기를 여는 방식은 쓰지 않는다.
2. **새 사업 등록 + 분납서 자동 채우기**
   - artifact의 pdf.js 파서를 `web/src/lib/parse/bunnap.ts`로 옮긴다(브라우저에서 실행, 파일은 서버에 올리지 않음). AI 없음.
   - 테스트: 파서 단위 테스트를 만든다. 텍스트 샘플은 가짜 값으로 만든다(실제 분납서 내용·연락처를 저장소에 넣지 않음).
   - 글자가 없는 PDF(스캔본)는 "직접 입력하세요" 안내 + 「Claude에서 읽기」 버튼(아래 4번 방식, 프롬프트 복사).
   - 저장하면 `project` 행이 생기고 **폴더 상태 = 폴더 대기**.
   - 같은 계약번호(납품요구번호)가 있으면 막는다.
3. **「Claude에서 폴더 만들기」 버튼** (폴더 대기 사업에만)
   - 클릭하면 아래 형식의 프롬프트를 클립보드에 복사하고 안내 토스트를 띄운다. 직원은 Claude 데스크톱에 붙여 넣는다.
   - `/02-영업본부팀:02-sales-project 로 사업 폴더를 만들어 줘. VISION OS 사업 ID: {project.id} · 유형: {유형} · 발주처: {발주처} · 사업명: {사업명} · 계약번호: {계약번호}. 폴더를 만든 뒤 그 폴더에 _vos.json 을 {"vos_project_id":"{project.id}","v":1} 내용으로 저장해 줘.`
4. **폴더 → 사업 연결 (동기화 받기)**
   - 지금 PC의 `sync.js`가 10분마다 Z: 사업 폴더 목록(`ZDATA` 형식: `{ok, at, count, items:[{path,name,num,type,client,dept,suffix,subs}]}`)을 만든다. 이것을 받을 **수신 엔드포인트**를 만든다: `POST /api/sync/folders` (Bearer 토큰, `.env`의 `SYNC_TOKEN`, 사내망/Tailscale 전용). 각 item에 `vosProjectId`(폴더에 `_vos.json`이 있으면)가 추가된다고 가정한다.
   - 매칭 순서 (artifact `zApply`를 서버 코드로 옮기되 아래 순서로 바꾼다):
     1. `vosProjectId` = `project.id` → 확정 연결
     2. 저장된 `folder_path`와 같음 → 연결 유지 (이름·번호·꼬리표 변경 반영, `project_event`에 기록)
     3. 같은 부모 폴더 + 같은 번호 → 이동/이름 변경으로 보고 연결
     4. 계약번호 또는 발주처+사업명 일치 → **자동 연결하지 않고** 「연결 후보」로 표시, 사람이 확인
     5. 아무것도 안 맞는 폴더 → 새 사업으로 만든다(지금 artifact와 같음, 출처 = 폴더)
   - 연결되면 폴더 상태 = 연결됨, 단계는 폴더 하위 이름 규칙(`STG`의 키워드)으로 판정. `_정산완료(YYMMDD)` 등 꼬리표 = 완료, 번호 1000 이상 = 영업 중, `999`로 시작 = 제외.
   - 같은 내용이 다시 오면(`at`이 같거나 이전) 아무것도 하지 않는다(멱등).
5. **DB 변경**: 새 Flyway 파일 `db/db/migration/V4__project_folder_link.sql`만 추가한다(V1~V3는 고치지 않음).
   - `project`에: `folder_path text UNIQUE`, `folder_link text NOT NULL DEFAULT 'pending' CHECK (folder_link IN ('pending','linked','candidate'))`, `folder_seen_at timestamptz`, `source text CHECK (source IN ('web','folder'))`, `contract_no text`(납품요구번호/계약번호, 부분 UNIQUE), `client_contact jsonb`(실수요부서 담당자 — 화면에는 영업본부만), 필요한 인덱스.
   - artifact 유형·상태 → 스키마 매핑표를 마이그레이션 주석에 적는다: `nap→delivery`, `proc→procure_delivery`, `cons→construction`, `svc→service`, `gen→construction + case_code '2'`(확인 필요), `lead→stage 0 + status open`, `run→open/delayed`, `done→done`.
6. **데이터 접근 경계**: 규칙상 Next.js는 DB에 직접 붙지 않는다(service-split). 하지만 Spring Boot(`api/`)가 아직 없다. 그래서:
   - 모든 읽기/쓰기를 `web/src/lib/repo/projects.ts` 한 파일의 함수(`listProjects`, `getProject`, `createProject`, `addComment`, `applyFolderSync`, `linkCandidate`)로만 한다. 화면·액션은 이 함수만 부른다.
   - v0 구현은 `pg`로 `vos_app` 계정에 직접 접속한다. 파일 맨 위에 `// TEMP(D24): Spring Boot API 생기면 이 파일만 fetch(API_INTERNAL_URL)로 교체`를 적는다.
   - 모든 쓰기는 `audit_log`에도 남긴다(누가, 무엇을).
7. **권한**: 영업본부 소속만 쓰기, 다른 부서는 읽기만(`permissions.ts` 방식). 로그인은 기존 Microsoft 로그인 그대로.

### 3. 이번에 하지 않는 것
- 서류 생성 버튼(납품계·착수계 등), NAS에 파일 쓰기/업로드, Python 워커, Claude API 호출, AI 도우미를 Claude로 바꾸기(artifact의 규칙형 도우미는 시간이 남으면 옮김), 금액 집계 대시보드.

### 4. 지켜야 할 것
- Z:/NAS는 읽기만. 이 작업에서 파일 시스템에 쓰는 코드가 없어야 한다.
- 실제 사업·기관 담당자·연락처를 시드나 테스트에 넣지 않는다. 시드는 가짜 데이터.
- 원가·수수료·단가·마진·급여는 화면·로그에 표시하지 않는다.
- `.env`, 토큰, 비밀번호를 커밋하지 않는다. `SYNC_TOKEN`은 `infra/.env.example`에 키 이름만.
- 브랜드: 메인 `#33aad3` · 보조 `#7fccdf` · `#2e90aa`, 강조 노랑(현재 단계·경고). 기존 `globals.css` 토큰을 먼저 쓴다.

### 5. 진행 방식
1. 위 자료를 읽고, 이해한 내용과 바꿀 파일 목록을 먼저 보여 준다. 위 사양과 저장소가 다르면(예: 메뉴 구조, 로그인 방식) 코드 전에 질문한다.
2. `superpowers:writing-plans`로 실행 계획을 쓰고 내 승인을 받는다.
3. 테스트 먼저(파서, 매칭 5단계, 멱등), 그다음 구현.
4. 끝나면: `npm run lint`, 테스트, `docker compose up` 후 화면 확인. 바꾼 파일 목록과 남은 일을 보고한다. `docs/knowledge-base`에 새 노트(`sales-board`)와 INDEX 갱신.

### 6. 완료 기준
- [ ] 분납서 PDF(글자 있는 것)로 새 사업 등록 → 새로고침·다른 계정에서도 보임
- [ ] 폴더 대기 사업에서 프롬프트 복사 → (가짜 sync 요청에 `vosProjectId` 포함) → 연결됨 + 단계 반영
- [ ] 폴더 이름 변경/번호 변경/꼬리표 추가가 같은 사업으로 유지되고 이력에 남음
- [ ] 마커 없는 폴더 → 새 사업 생성, 계약번호만 같으면 연결 후보로만 표시
- [ ] 같은 sync를 두 번 보내도 변화 없음
- [ ] 영업본부 외 계정은 등록·코멘트 버튼이 없음, 모든 쓰기가 audit_log에 남음

---

## 별도 작업 (이 프롬프트 밖, 케이디 담당)

| 작업 | 내용 | 기한 |
|---|---|---|
| 스킬 수정 | `02-sales-project`: 사업 ID를 받으면 새 폴더에 `_vos.json` 저장, 「현황판에 추가」 단계는 웹 파일럿 시작일부터 중단 | 12-12 |
| sync.js 수정 | 각 사업 폴더의 `_vos.json`을 읽어 `vosProjectId` 추가, 결과를 artifact 대신 `POST /api/sync/folders`로 전송 (확인 필요: sync.js 위치·실행 PC) | 12-12 |
| 결정 기록 | `기술_결정_기록.md`에 D24(Next.js 임시 DB 직접 접속, 교체 조건) · D25(폴더 연결 = `_vos.json` 마커) 추가 | 12-08 |
| NAS 확인 | 사업 폴더에 숨김 파일 1개 추가가 괜찮은지(백업·검색·직원 혼란) | 12-08 |

## 일정 (제안 · 담당 케이디)

| 기간 | 할 일 | 완료 기준 | 위험 |
|---|---|---|---|
| 12-08 ~ 12-10 | 계획 승인, V4 마이그레이션, `repo/projects.ts`, 파서 이전 + 테스트 | 파서 테스트 통과, 로컬 DB에 등록 | 메뉴/로그인 구조 차이 |
| 12-11 ~ 12-15 | 현황판 목록·상세·검색, 새 사업 폼, 코멘트 | 화면에서 등록·조회 | artifact 1,500줄 → 컴포넌트 분해 시간 초과 |
| 12-16 ~ 12-19 | sync 수신 + 매칭 5단계 + 연결 후보 화면 | 완료 기준 2~5 통과 | sync.js 수정이 늦으면 가짜 요청으로만 검증 |
| 12-22 ~ 12-26 | 권한, audit, 폴더 열기, 사내 서버 배포 | 완료 기준 전체 | 서버 하드웨어 미도착 → 기존 192.168.101.13 임시 |
| 12-29 ~ 01-09 | 영업본부 2명 시범 사용, 수정 | 1주 데이터 유실 0건 | 직원이 artifact와 웹을 동시에 씀 → artifact에 "웹으로 이동" 배너 |

## 결정 기록 (이 대화, 2026-12-05)
- artifact를 다시 배포하지 않고 `vision119-os` 웹으로 옮긴다(artifact 데이터는 `zdata.js` 스냅샷, 「추가」는 저장되지 않음).
- 분납서 자동 채우기는 AI가 아니라 브라우저 pdf.js + 정규식 → 그대로 옮김. Claude는 스캔본·예외에만.
- 범위 순서: ① 기록(사업 등록·코멘트) → ② 업로드(워커 필요) → ③ 서류 생성(스킬 로직 워커 이전).
- 폴더는 계속 `/02-sales-project` 스킬이 만든다. 웹은 「폴더 대기」로 저장하고, 폴더가 생기면 연결해 다음 단계로 간다(B안).
- 연결 키 = 폴더 안 `_vos.json`의 사업 ID (권장, NAS 확인 필요). 없는 폴더는 기존 매칭으로.
