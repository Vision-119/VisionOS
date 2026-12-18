# VISION OS

(주)비전정보통신 업무 포털 — 하나의 저장소(모노레포)에 화면 · API · 작업 서버 · DB · 실행 설정을 함께 둡니다.

| 폴더 | 내용 | 기술 |
|---|---|---|
| [`web/`](web/) | 화면 (포털) | Next.js 16 |
| [`api/`](api/) | 업무 로직 · 권한 · 로그인 · DB 읽기/쓰기 | Spring Boot (Java 21) — 준비 중 |
| [`worker/`](worker/) | 오래 걸리는 일: AI · NAS 색인 · 수집 | Python 3.12 — 준비 중 |
| [`db/`](db/) | PostgreSQL 17 + Flyway 마이그레이션 · 백업 스크립트 | Docker |
| [`infra/`](infra/) | docker-compose · Caddy(HTTPS · 경로) | Docker |
| [`docs/knowledge-base/`](docs/knowledge-base/INDEX.md) | 구조 · 결정 · 설정 순서 | — |

```
브라우저 ─https─> Caddy ─┬─ /api/* → api (Spring Boot)   ← 2단계부터
                         └─ 나머지  → web (Next.js)
api ──> db (Postgres) <── worker (job 테이블)
```

## 화면만 고칠 때 (가장 흔함)
```powershell
cd web
npm install
npm run dev        # http://localhost:3000
```

## 전부 Docker로 실행
```powershell
cd infra
copy .env.example .env               # 값 채우기
copy ..\db\.env.example ..\db\.env   # DB 비밀번호 채우기
docker compose up -d --build         # https://localhost
docker compose run --rm flyway migrate
```

## 화면에서 DB를 쓸 때 (`web/.env.local`, 키 이름만 — 값은 git·채팅에 올리지 않음)
- `DATABASE_URL` — web 이 접속할 Postgres 주소 (vos_app 계정)
- `SYNC_TOKEN` — Z: 폴더 동기화 요청 인증 토큰
- `TEST_DATABASE_URL` — DB 시험용 주소 (없으면 DB 시험은 건너뜀). 시험은 트랜잭션 안에서 돌고 되돌려진다.

## 운영에 올리는 순서 (직원 명부 DB, V7~V11)
앱에 기본 관리자 계정이 없으므로 이 순서를 지킵니다. 순서가 바뀌면 아무도 관리자로 로그인할 수 없습니다.
1. 운영 DB에 마이그레이션 적용 (V7 전에: 대소문자만 다른 중복 이메일이 없는지 `SELECT lower(email), count(*) FROM app_user GROUP BY 1 HAVING count(*) > 1;` 로 확인)
2. `tools/staff-import` 로 직원 명부 넣기 (먼저 미리보기, 그다음 `--apply`) — CSV `level` 칸: 수퍼관리자·관리자·팀장·멤버, 처음 넣을 때 수퍼관리자 한 명 이상
3. 배포 환경변수: `SESSION_SECRET`(32자 이상) · 첫 로그인을 열 때만 `FIRST_LOGIN_PASSWORD`(8자 이상)
4. 앱 배포 → 관리자 로그인 확인

로그인 쿠키는 `id.세션버전.만료.서명` 입니다(`web/src/lib/sessionToken.ts`). 「로그인 유지」를 끄면 브라우저를 닫을 때까지·최대 12시간, 켜면 30일입니다.
비밀번호 설정·초기화나 재직 상태 변경 때 `app_user.session_version` 이 올라가 그 사람의 기존 로그인이 모두 끝납니다(V11).
로그인 실패는 `login_attempt` 에 남고, 같은 주소 15분에 5번(같은 IP 30번) 틀리면 15분 동안 막힙니다.
테스트 계정(`…@vos.test`)은 개발(`npm run dev`)에서만 켜지고, 로컬 DB 에만 저장할 수 있습니다.

## 규칙
- 표 구조(스키마)는 `db/db/migration`의 새 V 파일로만 바꿉니다. 이미 적용된 V 파일은 고치지 않습니다.
- `.env`와 개인정보는 커밋하지 않습니다. 직원 명부는 DB(`app_user`)에 있고, 넣을 때는 `tools/staff-import` 로 git 밖 CSV 에서 넣습니다.
- 폴더별 담당자는 [`.github/CODEOWNERS`](.github/CODEOWNERS) — 해당 폴더 변경은 담당자 리뷰를 받습니다.
