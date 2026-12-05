---
id: 20261205-sales-board
title: 영업본부 현황판 (실데이터) · 폴더 동기화
tags: [backend, infra]
created: 2026-12-05
updated: 2026-12-05
related: [20261201-service-split, 20261201-compose-layout]
summary: 「VS 영업본부 현황판」을 웹에 옮긴 구조 — 데이터 흐름, 폴더 매칭 5단계, _vos.json 마커, basic_info 키, TEMP(D24) 교체 지점, 테스트 sync 방법, 남은 확인 사항.
---

# 영업본부 현황판 (실데이터) · 폴더 동기화

> Summary: 「VS 영업본부 현황판」을 웹에 옮긴 구조 — 데이터 흐름, 폴더 매칭 5단계, _vos.json 마커, basic_info 키, TEMP(D24) 교체 지점, 테스트 sync 방법, 남은 확인 사항.

## Context
artifact 로 쓰던 현황판을 `/sales` 아래 실제 화면으로 옮겼다. 데이터는 Postgres(`project`, `project_event`, `audit_log`)에 남고 모두가 같은 데이터를 본다. Spring Boot(`api/`)가 아직 없어서 Next.js 가 `pg` 로 `vos_app` 계정에 직접 붙는다(임시, D24). 쓰기는 영업본부(와 관리자)만, 로그인한 나머지 모두(다른 부서 포함)는 읽기만(결정 6). `/sales` 레이아웃은 부서 제한(DeptShell)을 쓰지 않고, 쓰기는 `canWriteSales` 가 화면·액션에서 막는다. 등록 화면은 쓰기 권한이 없으면 안내(NoAccess)만 보인다.

## 데이터 흐름
```
[새 사업 폼 (분납서 PDF → 브라우저 pdf.js)]  ─┐
                                             ├→ server action ─→ lib/repo/projects.ts ─→ Postgres
[PC의 sync.js → POST /api/sync/folders]     ─┘   (canWriteSales)     (유일한 SQL)        project / project_event / audit_log / sync_state
```
- 화면·액션은 `web/src/lib/repo/projects.ts` 의 함수(`listProjects`, `getProject`, `createProject`, `addComment`, `applyFolderSync`, `linkCandidate`)만 부른다. 모든 쓰기는 `audit_log` 에도 남는다(폴더 동기화는 실행 1회당 요약 1행).
- 분납서 파서 `web/src/lib/parse/bunnap.ts` 는 브라우저에서만 돈다(파일을 서버에 올리지 않음, AI 없음). 글자 없는 스캔본은 직접 입력 안내.
- 판정·매핑 규칙(유형·단계·서류, 스키마 매핑) 은 `web/src/lib/sales/rules.ts`, 폴더 열기(경로 복사 · `visionfolder:` 링크)는 `web/src/lib/sales/folderLink.ts`. 서버가 NAS 에 쓰는 코드는 없다.
- 화면: `web/src/app/(main)/(dept)/sales/(division)/` 아래 현황판(`page.tsx`), 상세(`projects/[id]`), 등록(`projects/new`), 쓰기 액션(`actions.ts`). 권한 판정은 `web/src/lib/permissions.ts` 의 `canWriteSales`.
- DB 변경은 `db/db/migration/V4__project_folder_link.sql` 하나(`folder_path`는 기존 `nas_path` 재사용, `folder_link`·`folder_seen_at`·`source`·`contract_no`·`client_contact` 등 추가). 유형 매핑표는 이 파일 주석에 있다.

## 폴더 매칭 5단계 (`web/src/lib/sales/folderSync.ts`)
sync 한 번(`ZDATA` 형식 payload)을 받으면 폴더 item 마다 위에서부터 첫 일치로 정한다.

| 순서 | 조건 | 결과 |
|---|---|---|
| 1 | item 의 `vosProjectId` = `project.id` (마커) | 확정 연결. 같은 마커가 여러 폴더(복사본)에 있으면 저장된 경로와 같은 것을 먼저 고르고, 나머지 복사본은 뒤 단계로 |
| 2 | 저장된 경로와 같음 | 연결 유지, 이름·번호·꼬리표 변경은 `folder_changed` 이력 |
| 3 | 같은 부모 폴더 + 같은 번호(유일할 때만) | 이동/이름 변경으로 보고 연결 |
| 4 | 계약번호(6자 이상) 또는 발주처+사업명 키 일치 | **자동 연결 안 함**, 「연결 후보」(`candidate`) — 사람이 `linkCandidate` 로 확정 |
| 5 | 아무것도 안 맞음 | 새 사업 생성(`source='folder'`, `created_from_folder`) |

보충 규칙 (코드와 테스트 `folderSync.test.ts` 로 고정):
- 4a: 이미 후보인 사업의 같은 폴더가 다시 오면 다시 후보로(새로 만들지 않음).
- 3b: 부모가 다른 이동은 폴더 이름(꼬리표 뺀 기본 이름)이 유일할 때만 연결. 같은 이름의 연결 안 된 사업이 따로 있으면 거부(보수적).
- 번호가 `999` 로 시작하는 폴더는 무시. 이미 연결된 사업의 폴더가 999 가 되면 연결은 안 하고 「폴더를 찾을 수 없음」 처리.
- 한글 경로는 NFC 로 정규화해 비교(윈도/맥 NFD 차이). item 하나는 최대 한 번만 쓴다.
- 단계는 하위 폴더 이름 규칙으로 판정. 꼬리표 `_정산완료`·`_입금완료`·`_계약취소`·`_완료`·`_인수인계`(뒤에 `(YYMMDD)` 가능) = 완료(서류 전부), 번호 1000 이상 = 영업 중.
- 폴더 경로 해제: 연결·생성하려는 경로를 다른(삭제되지 않은) 사업이 쥐고 있으면 그 사업의 `nas_path` 를 비우고 `folder_link='pending'` 으로 돌린 뒤 `folder_changed` 이력(「폴더가 다른 사업에 연결되어 연결을 해제함」)을 남긴다. 경로 충돌 하나가 sync 전체를 실패시키지 않게 하기 위함. `nas_path` 유일 색인은 `deleted_at IS NULL` 인 행에만 건다(부분 유일 색인).
- 연결됐던 폴더가 사라졌다가 다시 보이면 `folder_changed`(「폴더 다시 확인됨」)를 남긴다.
- 멱등: `sync_state`(source `z`)의 `last_at` 과 같거나 이전 `at` 은 통째로 건너뜀. 같은 상태가 다시 오면 이력도 안 쌓음. 빈 payload·`ok:false`·잘못된 `at` 은 400.
- 같은 sync 가 동시에 두 번 오지 않도록 advisory lock 으로 직렬화.

## `_vos.json` 마커
사업 폴더 안 숨김 파일 `{"vos_project_id":"<project.id>","v":1}`. `/02-sales-project` 스킬이 폴더를 만들 때 저장하고, `sync.js` 가 읽어 item 에 `vosProjectId` 로 붙인다(둘 다 **아직 작업 전** — 아래 남은 확인 참고). 폴더를 복사하면 숨김 파일도 따라가므로 1단계는 저장된 경로의 폴더를 우선한다. 웹의 「Claude에서 폴더 만들기」 버튼은 사업 ID·유형·발주처·사업명·계약번호가 든 프롬프트를 클립보드에 복사한다(폴더 대기 사업에만). 마커가 없는 폴더는 2~5단계로 처리.

## `project.basic_info` (jsonb) 키
| 키 | 값 | 쓰는 곳 |
|---|---|---|
| `lead` | `true` 면 영업 중(리드) | 등록 폼, sync(번호 1000 이상) |
| `contractor` | 계약 상대(수의 등) 문자열 | 등록 폼 |
| `docs` | `{서류키: true}` 폴더에서 판정된 서류 | sync |
| `tag` | 폴더 꼬리표 | sync |
| `folder_no` | 폴더 번호 | sync |
| `dept` | 폴더에서 읽은 부서 | sync(있을 때) |

실수요부서 담당자는 `client_contact`(jsonb) 컬럼 — 화면에는 영업본부만 보인다. 원가·단가·마진은 어디에도 두지 않는다.

## TEMP(D24) 교체 지점
`web/src/lib/repo/projects.ts` 맨 위에 `// TEMP(D24)` 표시. 이 파일이 **유일한 SQL** 이다. Spring Boot API 가 생기면 이 파일의 함수 본문만 `fetch(API_INTERNAL_URL)` 로 바꾸고, 화면·액션·sync 라우트는 그대로 둔다. `web/src/lib/pg.ts`(커넥션 풀)와 `DATABASE_URL` 은 그때 지운다. 규칙상 Next.js 가 DB 에 직접 붙지 않는 것이 원칙이므로 임시라는 점을 잊지 말 것.

## 테스트 sync 보내는 법
엔드포인트 `POST /api/sync/folders` (`web/src/app/api/sync/folders/route.ts`). `Authorization: Bearer <SYNC_TOKEN>` 필수. 환경 키 이름: `DATABASE_URL`, `SYNC_TOKEN` (값은 `infra/.env`, 키 이름만 `infra/.env.example`). 사내망/Tailscale 에서만 열 것(`infra/Caddyfile` 이 `/api/sync/*` 를 사설·Tailscale 주소가 아니면 403 으로 막는다. api 컨테이너를 켜도 이 경로는 web 으로 가야 함).
```
curl -X POST https://<host>/api/sync/folders \
  -H "Authorization: Bearer $SYNC_TOKEN" -H "Content-Type: application/json" \
  -d '{"ok":true,"at":"2099-01-01T00:00:00Z","count":1,"items":[
        {"path":"Z:/가상/1001_가상시청_테스트","name":"1001_가상시청_테스트","num":"1001",
         "type":"nap","client":"가상시청","dept":"","suffix":"","subs":[],
         "vosProjectId":"<폴더 대기 사업의 id>"}]}'
```
응답 코드: 200(건수) · 400(JSON/payload 오류, `ok` 가 불리언이 아님, 잘못된 `items`, 빈 목록, 잘못된 `at`) · 401(토큰 틀림) · 413(본문 너무 큼) · 500(그 외, 상세 숨김) · 503(`SYNC_TOKEN` 미설정). 같은 `at` 으로 다시 보내면 skip. 가짜 값만 쓰고 실제 사업명·기관은 넣지 않는다.

테스트: `cd web && npm test` (DB 없이 순수 로직·라우트), DB 테스트는 `TEST_DATABASE_URL`(vos_app 접속 문자열)을 주면 함께 돈다. DB 테스트는 트랜잭션 롤백으로 데이터를 남기지 않지만 **이미 커밋된 같은 계약번호가 있으면 중복 검사에 걸린다** — 테스트용 DB 는 개발 시드(계약번호 `TEST-0001`·`TEST-0002`)와 분리하거나 시드를 지우고 돌린다.

## 남은 확인 · 알려진 한계
- **NAS 확인(케이디, 12-08):** `sync.js` 가 숨김 파일 `_vos.json` 을 볼 수 있고 읽을 수 있는지, 사업 폴더에 숨김 파일 1개가 백업·검색·직원 혼란에 괜찮은지. 확인 전에는 마커 없이도 2~5단계로 동작.
- **유형 `gen` → `construction` + `case_code '2'` 매핑은 확인 필요**(V4 주석에 같은 표시).
- `organization` 에 이름 UNIQUE 가 없어, 동시에 같은 발주처를 처음 등록하면 중복 기관이 생길 수 있음(find-or-create).
- 부모가 다른 이동 감지는 보수적 — 연결 안 된 다른 사업이 같은 이름이면 연결을 거부하고 새 사업/후보로 처리.
- **브라우저 확인 아직 안 함:** PDF 업로드 자동 채우기, 코멘트 전송(스피너·입력 비움), 「이 폴더로 연결」 클릭.
- `infra` 의 `docker compose up` 은 실행하지 않음(`infra/.env` 에 실제 비밀값 필요). `https://localhost/sales` 확인은 미완.
- 케이디 별도 작업(원 프롬프트, 미완): `02-sales-project` 스킬의 `_vos.json` 저장, `sync.js` 수정(마커 읽기 포함)(`vosProjectId` 추가 · 이 엔드포인트로 전송), 결정 기록 D24(임시 DB 직접 접속) · D25(폴더 연결 = `_vos.json` 마커).

## Related
- [서비스 역할 분담](infra/service-split.md) — prerequisite: Next.js 가 DB 에 직접 붙지 않는 규칙과 D24 예외의 배경.
- [폴더 구조 · docker-compose](infra/compose-layout.md) — see-also: `infra/.env` 위치, db 마이그레이션 폴더.
