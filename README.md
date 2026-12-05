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

## 규칙
- 표 구조(스키마)는 `db/db/migration`의 새 V 파일로만 바꿉니다. 이미 적용된 V 파일은 고치지 않습니다.
- `.env`, `web/data/staff.json`(개인정보)은 커밋하지 않습니다.
- 폴더별 담당자는 [`.github/CODEOWNERS`](.github/CODEOWNERS) — 해당 폴더 변경은 담당자 리뷰를 받습니다.
