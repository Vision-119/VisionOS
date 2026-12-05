# VISION OS Knowledge Base — Index

## How to use this KB (for agents)
1. Read this index first. Pick notes by their descriptions; open only those.
2. Prefer opening 1–3 specific notes over scanning everything.
3. Cite the note `id` when you use information from it.
4. 기술 결정 원본은 Claude 프로젝트 문서 `process-platform/기술_결정_기록.md`(D1~). 이 KB와 다르면 결정 기록이 우선.

## How to update this KB (for agents)
- New idea → new atomic note. Same idea changed → edit in place and bump `updated`.
- Any create / rename / delete MUST update this registry and the topic's `_topic.md` in the same change.
- Use only tags from the controlled list below; add a tag here before using it.
- 비밀번호·인증서·.env 값·개인정보는 절대 적지 않는다.

## Controlled tags
`infra`, `docker`, `backend`, `auth`, `ops`

## Registry
### infra
- `20261201-service-split` — **서비스 역할 분담 (Next.js · Spring Boot · Python)** — `topics/infra/service-split.md` — 어떤 기능을 어느 서비스에 둘지 정하는 규칙과 기능별 배치표.
- `20261201-request-routing` — **Caddy 경로 규칙 · HTTPS · 네트워크** — `topics/infra/request-routing.md` — Caddy가 HTTPS와 경로(/api → Spring Boot, 나머지 → Next.js)를 모두 맡는 구조, 인증서 방식, 내부 네트워크 분리.
- `20261201-compose-layout` — **폴더 구조 · docker-compose 구성** — `topics/infra/compose-layout.md` — 모노레포 폴더 구조, compose 서비스 6개, Dockerfile 3종 뼈대.
- `20261201-auth-ownership` — **로그인은 Spring Boot 한 곳** — `topics/infra/auth-ownership.md` — 지금 Next.js에 있는 로그인 코드를 Spring Boot로 옮기는 이유와 순서.
- `20261201-setup-checklist` — **설정 체크리스트 (Docker · Caddy · Spring Boot · Python)** — `topics/infra/setup-checklist.md` — 처음 Docker Compose를 쓰는 사람이 위에서부터 체크하며 따라가는 설정 체크리스트 — 명령과 확인 방법 포함.
- `20261201-setup-runbook` — **단계별 설정 순서 (12월 마일스톤)** — `topics/infra/setup-runbook.md` — 로컬 compose부터 사내 서버 이전까지 날짜·완료 기준·위험이 있는 실행 순서.

### sales
- `20261205-sales-board` — **영업본부 현황판 (실데이터) · 폴더 동기화** — `topics/sales-board.md` — 현황판 데이터 흐름, 폴더 매칭 5단계, `_vos.json` 마커, basic_info 키, TEMP(D24) 교체 지점, 테스트 sync 방법, 남은 확인 사항.
