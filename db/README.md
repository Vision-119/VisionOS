# VISION OS 업무 DB — 사용 설명서

PostgreSQL 17 + pgvector를 Docker로 실행하고, 표 구조는 **Flyway 마이그레이션 파일**로 관리합니다.
**지금은 내 PC에서 쓰고, 사내 서버가 준비되면 이 폴더를 그대로 서버에 복사해서 같은 명령을 실행**합니다. 바뀌는 것은 `.env`(비밀번호·환경)뿐입니다.

- 작성: 2026-12-01 · 담당: 케이디 · 근거: 기술 결정 D14(사내 보관) · D22(Spring Boot + Flyway) · D23(사내 서버)
- 스키마 원본: `process-platform/DB_스키마_v0.sql` (41개 표) → `db/migration/V1__init_schema.sql`

---

## 1. 폴더 구성

| 경로 | 내용 | 서버에도 들어가나 |
|---|---|---|
| `docker-compose.yml` | DB + Flyway 실행 설정 | 예 (그대로) |
| `.env.example` | 설정 견본. 복사해서 `.env`로 만들어 씀 | `.env`는 PC·서버 각각 따로 |
| `db/init/01_roles.sh` | 빈 DB를 처음 만들 때 앱·워커·백업 계정 생성 | 예 |
| `db/migration/V1__init_schema.sql` | 표 41개 (스키마 v0) | 예 |
| `db/migration/V2__reference_data.sql` | 회사 3개 · 역할 4개 (실제 값) | 예 |
| `db/migration/V3__db_account_grants.sql` | 계정별 최소 권한 | 예 |
| `db/seed/dev_seed.sql` | **가짜** 사람·사업·부서 (개발용) | **아니오** (서버에서는 실행이 막힘) |
| `scripts/*.ps1` | 내 PC(Windows)용: 시작 · 가짜 데이터 · 초기화 · 백업 · 복구 | — |
| `scripts/backup.sh` | 사내 서버(Ubuntu)용 매일 백업 | 예 |

## 2. DB 계정 (D14 최소 권한)

| 계정 | 누가 씀 | 할 수 있는 것 |
|---|---|---|
| `vos_admin` | 사람(케이디) — 마이그레이션·복구만 | 전부. **앱에 넣지 않음** |
| `vos_app` | Spring Boot 앱 | 읽기·추가·수정. **삭제 불가**(삭제 대신 `deleted_at`). `audit_log`는 추가만 |
| `vos_worker` | Python 작업 서버 | 전부 읽기 + 색인·작업 큐·알림만 쓰기 |
| `vos_backup` | 백업 스크립트 | 읽기만 |

(2026-12-01 시험: 위 규칙 11개 항목 모두 통과, 백업 → 새 DB 복구 → 표 41개·데이터 일치 확인)

## 3. 내 PC에서 처음 시작하기

준비: **Docker Desktop** 설치·실행.

```powershell
cd C:\Users\vision-AA\Desktop\케이디\vision-os-db     # 이 폴더를 둔 곳
copy .env.example .env                                  # 그다음 .env 를 열어 비밀번호 4개를 바꿈
powershell -ExecutionPolicy Bypass -File scripts\setup-dev.ps1 -Seed
```
끝나면 `flyway info` 표에 V1·V2·V3가 `Success`로 나옵니다.

DB 보기 도구(DBeaver, pgAdmin 등) 접속 정보: 호스트 `localhost`, 포트 `5432`, DB `visionos`, 사용자 `vos_admin`, 비밀번호 = `.env` 값.

## 4. 자주 쓰는 명령 (내 PC)

| 하고 싶은 것 | 명령 |
|---|---|
| DB 켜기 | `docker compose up -d db` |
| DB 끄기 (데이터 유지) | `docker compose stop db` |
| 새 마이그레이션 적용 | `docker compose run --rm flyway migrate` |
| 적용 상태 보기 | `docker compose run --rm flyway info` |
| 백업 | `scripts\backup.ps1` → `backups\visionos_날짜_시간.dump` |
| 복구 시험 (안전) | `scripts\restore.ps1 -File backups\파일.dump` |
| 개발 DB 전부 지우고 다시 | `scripts\reset-dev.ps1` (RESET 입력) |

## 5. 표를 바꾸는 규칙 (가장 중요)

1. **이미 적용된 V 파일은 절대 고치지 않는다.** 고치면 Flyway가 체크섬 오류로 멈춤.
2. 바꿀 것은 새 파일로: `V4__add_login_columns.sql`, `V5__...` (번호 + 밑줄 2개 + 설명).
3. 내 PC에서 `migrate` → 화면·앱으로 확인 → git에 올림 → 서버에서 같은 `migrate`.
4. DB 보기 도구에서 표를 손으로 고치지 않는다. 그러면 PC와 서버 구조가 달라짐.
5. 나중에 Spring Boot가 생기면 이 `db/migration` 파일들을 `src/main/resources/db/migration`으로 옮기고 Spring Boot가 시작할 때 Flyway를 실행하게 해도 됨 (같은 파일 · 같은 기록표).

## 6. 사내 서버로 옮기기 (서버 준비 후)

1. 서버: Ubuntu 24.04 + Docker 설치, UPS·Tailscale 설정 (`사내_서버_사양_제안_v0.md`).
2. 이 폴더를 git으로 서버에 받음 (예 `/opt/vision-os-db`). **`backups/`와 `.env`는 복사하지 않음.**
3. 서버용 `.env` 새로 작성: `APP_ENV=prod`, **PC와 다른 비밀번호**, `BACKUP_NAS_DIR`(NAS 백업 경로).
4. `docker compose up -d --wait db` → `docker compose run --rm flyway migrate`. **seed는 하지 않음** (APP_ENV=prod면 막힘).
5. 매일 백업 등록: `crontab -e` → `30 2 * * * /opt/vision-os-db/scripts/backup.sh >> /var/log/visionos-backup.log 2>&1`
6. **복구 시험 1회** (다른 PC나 시험 DB에 백업을 풀어 봄). 통과 전에는 실제 데이터를 넣지 않음.
7. DB 포트는 `127.0.0.1`에만 열려 있음 → 같은 서버의 Spring Boot·워커만 접속. 방화벽·공유기에서 5432를 절대 열지 않음.

> 개발 PC의 가짜 데이터는 서버로 옮기지 않습니다. 서버는 빈 DB + V1~V3에서 시작합니다.
> 만약 PC에서 만든 **진짜** 데이터를 옮겨야 하면: PC에서 `backup.ps1` → 서버에서 복구. 단, 가짜 데이터가 섞여 있지 않은지 먼저 확인.

## 7. 아직 없는 것 · 확인 필요

- **RLS(회사별 행 분리)**: v0 스키마에 아직 없음. 지금은 앱(Spring Boot) 코드에서 `company_id`로 거릅니다. DB 단계 분리는 V4 이후 추가 예정.
- **아이디·비밀번호 로그인(D21)**: `app_user`에 비밀번호 해시·잠김 칸이 없음 → V4에서 추가 필요.
- `bom_line`의 기본키에 `process_step`이 들어 있어 공정이 없는 BOM 줄은 넣을 수 없음 → 생산팀 BOM 작업 때 결정.
- 부서 이름·순서(영업기획팀 포함 여부)는 확인 필요 → 확정되면 V 파일로 실제 부서를 넣음 (지금은 개발용 seed에만 있음).
- 유디피시스·소공 사업자등록번호: 확인 필요.
- `scripts/*.ps1`과 `backup.sh`는 문법 확인만 했고 실제 Windows·서버에서는 아직 실행 전 → 첫 실행 때 결과 확인.

## 8. 문제가 생기면

| 증상 | 확인 |
|---|---|
| `setup-dev.ps1`이 "DB 시작 실패" | Docker Desktop이 켜져 있는지 |
| 포트 5432 사용 중 | 다른 Postgres가 켜져 있음 → `.env`의 `DB_PORT=5433`으로 바꾸고 다시 |
| Flyway "checksum mismatch" | 이미 적용된 V 파일을 고친 것 → 되돌리고 새 V 파일로 |
| V3에서 "계정이 없습니다" | DB를 init 스크립트 없이 만든 것 → (개발 PC) `reset-dev.ps1` |
| 한글이 깨짐 | 스크립트를 메모장 등으로 저장하면서 BOM이 빠짐 → "UTF-8 (BOM)"으로 다시 저장 |
