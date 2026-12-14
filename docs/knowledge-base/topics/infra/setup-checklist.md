---
id: 20261201-setup-checklist
title: 설정 체크리스트 (Docker · Caddy · Spring Boot · Python)
tags: [infra, docker, ops]
created: 2026-12-01
updated: 2026-12-01
related: [20261201-setup-runbook, 20261201-compose-layout, 20261201-request-routing, 20261201-auth-ownership]
summary: 처음 Docker Compose를 쓰는 사람이 위에서부터 체크하며 따라가는 설정 체크리스트 — 명령과 확인 방법 포함.
---

# 설정 체크리스트 (Docker · Caddy · Spring Boot · Python)

> Summary: 처음 Docker Compose를 쓰는 사람이 위에서부터 체크하며 따라가는 설정 체크리스트 — 명령과 확인 방법 포함.

## Context
담당: 케이디. 위에서부터 순서대로. 체크(`[x]`)할 때 옆에 날짜와 메모를 적는다. 막히면 그 줄에 `⚠️ 막힘: 이유`를 적고 다음 날 이어서.
명령은 PowerShell 기준. 정문 = Caddy(HTTPS), Tailscale 없음.

## 먼저 알아 둘 단어 (5개)
| 단어 | 뜻 |
|---|---|
| 이미지(image) | 프로그램 + 실행 환경을 묶은 설치 파일. `Dockerfile`로 만든다 |
| 컨테이너(container) | 이미지를 실행한 것. 지워도 이미지로 다시 만든다 |
| 서비스(service) | `docker-compose.yml` 안의 컨테이너 하나 (caddy, web, api, worker, db) |
| 볼륨(volume) | 컨테이너를 지워도 남는 저장 공간 (DB 데이터, 인증서) |
| `depends_on` | "이 서비스는 저것이 켜진 뒤에 켠다" 순서 지정 |

---

## 0. 준비 (30분)
- [ ] Docker Desktop 실행 중 확인 → `docker version` 에 Client/Server 둘 다 나옴
- [ ] `docker compose version` → v2 이상
- [ ] 화면 저장소 현재 상태 커밋: `git status` 깨끗하게 → `git commit -am "before infra"`
- [ ] 기존 DB 폴더 확인: `data\vision-os-db\` 에서 `docker compose ps` → `visionos-db` 가 있으면 `docker compose stop db` (포트 충돌 방지)

## 1. 폴더 정리 (1시간) — 이동 전 확인 필요
- [ ] 새 상위 폴더 `vision-os\` 만들기
- [ ] 화면 코드 → `vision-os\web\` (`git mv` 사용, 기록 유지)
- [ ] DB 폴더 `data\vision-os-db\db`, `scripts` → `vision-os\db\`
- [ ] 빈 폴더 만들기: `api\`, `worker\`, `infra\`
- [ ] 확인: `web\` 에서 `npm run dev` → http://localhost:3000 로그인 화면 (아무것도 안 깨짐)
- [ ] 각 폴더에 `.dockerignore` 작성: `node_modules`, `.next`, `.env*`, `data/staff.json`, `build`, `.git`

## 2. infra 기본 파일 (1시간)
- [ ] `infra\.env.example` 작성 (DB 이름·포트, 비밀번호 4개 자리만) → 복사해서 `infra\.env`, 비밀번호 채우기
- [ ] `infra\.gitignore` 에 `.env` 추가
- [ ] `infra\docker-compose.yml` 에 **db + flyway만** 먼저 (기존 파일 내용 옮김, 볼륨 경로를 `../db/...`로)
- [ ] 실행: `cd infra` → `docker compose up -d db`
- [ ] 확인: `docker compose ps` → db `healthy`
- [ ] `docker compose run --rm flyway info` → V1·V2·V3 `Success`

## 3. 화면(web) 컨테이너 (2시간)
- [ ] Next 16 문서에서 standalone 출력 확인: `web\node_modules\next\dist\docs\` 검색 "standalone"
- [ ] `web\next.config.ts` 에 `output: "standalone"` 추가
- [ ] `web\Dockerfile` 작성 (compose-layout 노트의 web 뼈대)
- [ ] 이미지만 먼저 빌드: `docker compose build web` → 오류 없이 끝남
- [ ] compose에 `web` 서비스 추가 (`networks: [edge]`, 포트 열지 않음)
- [ ] 비밀 값 환경변수: `SESSION_SECRET`(32자 이상), `FIRST_LOGIN_PASSWORD`(8자 이상, 첫 로그인 기간에만) 는 `.env`에서 주입 — 이미지에 넣지 않음. 직원 명부는 DB(V7) + `tools/staff-import`

## 4. Caddy 정문 (1시간)
- [ ] `infra\Caddyfile` 작성 — 우선 `localhost { tls internal ... }` 블록만 (request-routing 노트)
- [ ] compose에 `caddy` 서비스 추가: `ports: ["443:443", "80:80"]`, 볼륨 `caddy_data`, `caddy_config`, `depends_on: [web]`
- [ ] 실행: `docker compose up -d --build`
- [ ] 확인: https://localhost → 로그인 화면 (처음엔 브라우저 경고 = 정상, `tls internal` 이라서)
- [ ] 확인: `docker compose logs caddy` 에 오류 없음
- [ ] ✅ **마일스톤 1: Caddy → Next.js 연결**

## 5. Spring Boot(api) 뼈대 (반나절~1일)
- [ ] JDK 21 설치 확인: `java -version`
- [ ] https://start.spring.io 에서 생성 — Gradle · Java 21 · 의존성: Spring Web, Spring Security, JDBC API, PostgreSQL Driver, Validation, Actuator, Spring Session JDBC
- [ ] `api\` 에 압축 풀기
- [ ] `application.yml`: `server.forward-headers-strategy: framework`, `spring.flyway.enabled: false`, DB 접속은 환경변수로
- [ ] `GET /api/health` 컨트롤러 1개 (Security에서 이 주소만 허용)
- [ ] 로컬 실행 확인: `.\gradlew bootRun` → http://localhost:8080/api/health 200
- [ ] `api\Dockerfile` 작성 (compose-layout 노트의 api 뼈대)
- [ ] compose에 `api` 추가: `networks: [edge, backend]`, `depends_on: db (healthy)`, `mem_limit: 3g`, 사용자 `vos_app`
- [ ] Caddyfile에 `handle /api/* { reverse_proxy api:8080 }` 추가 → `docker compose restart caddy`
- [ ] 확인: `curl -k https://localhost/api/health` → 200
- [ ] ✅ **마일스톤 2: Caddy → Spring Boot 연결**

## 6. 네트워크 잠그기 (30분)
- [ ] compose에 `networks: edge, backend(internal: true)` 정의, 서비스별로 배정
- [ ] db의 `ports` 는 `docker-compose.dev.yml` 로만 이동 (`127.0.0.1:5432`)
- [ ] 확인: web 안에서 db 안 닿음 → `docker compose exec web sh -c "nc -z db 5432 || echo blocked"` → `blocked`

## 7. 첫 실제 API (1일)
- [ ] `GET /api/teams` — `vos_app` 계정으로 DB 조회
- [ ] Next.js 화면 1개를 `lib/org.ts` 대신 `API_INTERNAL_URL/api/teams` 로
- [ ] 확인: 화면에 DB 데이터 표시

## 8. 로그인 이전 (2~3일) — auth-ownership 노트
- [ ] V4 마이그레이션: `app_user` 에 비밀번호 해시·실패 횟수·잠김 시각 칸
- [ ] Spring Session JDBC 표 (V5 마이그레이션)
- [ ] `/api/auth/login`, `/logout`, `/first-login`, `/api/me`
- [ ] argon2id, 5회 실패 → 10분 잠김, audit_log 기록
- [ ] Next `(auth)/actions.ts` → API 호출로 교체, `getSession()` → `/api/me`
- [ ] 삭제: `lib/password.ts`, `DEMO_PASSWORD`, `SESSION_SECRET` 기본값, `nodemailer`
- [ ] 확인: 로그인 → `docker compose restart api` → 여전히 로그인 상태
- [ ] 확인: 틀린 비밀번호 5번 → 잠김
- [ ] ✅ **마일스톤 3: 로그인은 Spring Boot 한 곳**

## 9. Python 작업 서버(worker) (1~2일)
- [ ] `worker\requirements.txt` (psycopg 등), `worker\Dockerfile`
- [ ] `job` 테이블 폴링: `SELECT ... FOR UPDATE SKIP LOCKED` → 처리 → `done`
- [ ] heartbeat: 30초마다 DB에 기록
- [ ] compose에 `worker` 추가: `networks: [backend]`, 포트 없음, 사용자 `vos_worker`
- [ ] 개발용 NAS 대신 샘플 폴더 복사본을 `/mnt/nas:ro` 로 연결
- [ ] 확인: API로 넣은 job이 10초 안에 `done`

## 10. 백업 · 복구 (반나절)
- [ ] 기존 `backup.ps1` 로 백업 1회
- [ ] `restore.ps1` 로 새 DB 복구 → 표 수·행 수 일치
- [ ] 복구 시험 통과 전에는 실제 데이터 넣지 않음

## 11. 인증서 방식 결정 (12-08까지)
- [ ] 허브웹: `os` 서브도메인 A 레코드 추가 가능 여부, DNS API 유무 문의
- [ ] 방식 선택: A 사내 전용 DNS-01(추천, 포트 개방 없음) / B 공개 포트포워딩(외부 접속 가능, 보안 부담) — request-routing 노트 표
- [ ] B를 고르면: 대표 승인(D14 「인바운드 0」 변경), 공인 고정 IP 확인
- [ ] Caddyfile의 `os.vision119.com` 블록 완성 (A면 DNS 플러그인 들어간 Caddy 이미지)

## 12. 사내 서버로 옮기기 (12-12)
- [ ] Ubuntu 24.04 + Docker 설치, UPS
- [ ] `git clone` → `/opt/vision-os`
- [ ] 서버용 `infra/.env` 새로 작성 (PC와 다른 비밀번호, `APP_ENV=prod`)
- [ ] `docker compose up -d --build` → `docker compose run --rm flyway migrate` (seed 금지)
- [ ] 매일 백업 cron 등록
- [ ] 확인: 다른 PC에서 https://os.vision119.com → 경고 없이 로그인
- [ ] ✅ **마일스톤 4: 사내 서버 가동**

---

## 매일 쓰는 명령 (infra 폴더)
| 하고 싶은 것 | 명령 |
|---|---|
| 전부 켜기 | `docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d --build` |
| 상태 | `docker compose ps` |
| 로그 | `docker compose logs -f api` (web, caddy, worker, db) |
| 하나만 다시 빌드 | `docker compose up -d --build web` |
| 끄기 (데이터 유지) | `docker compose down` |
| ⛔ 쓰지 말 것 | `docker compose down -v` (DB·인증서 볼륨 삭제) |

## 자주 막히는 곳
| 증상 | 확인 |
|---|---|
| `port is already allocated` | 같은 포트를 다른 프로그램이 씀 (예전 db 컨테이너, IIS 443) → 끄거나 포트 변경 |
| web 빌드 중 `npm ci` 실패 | `package-lock.json` 이 같이 복사됐는지 |
| Caddy `502` | 뒤쪽 서비스가 아직 안 켜짐 → `docker compose logs web` / `api` |
| api가 DB 접속 실패 | 주소가 `localhost` 가 아니라 `db` 인지 (컨테이너끼리는 서비스 이름) |
| 한글 깨짐 | 파일을 UTF-8로 저장 |

## Related
- [단계별 설정 순서](setup-runbook.md) — see-also: 같은 순서의 날짜·위험 표.
- [폴더 구조 · compose](compose-layout.md) — prerequisite: compose · Dockerfile 뼈대.
- [Caddy 경로 규칙 · HTTPS](request-routing.md) — prerequisite: Caddyfile과 인증서 방식.
- [로그인은 Spring Boot 한 곳](auth-ownership.md) — see-also: 8번 상세.
