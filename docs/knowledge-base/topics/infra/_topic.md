# Infra

VISION OS를 Docker로 실행하는 구조: Caddy(정문) · Next.js(화면) · Spring Boot(API) · Python(작업 서버) · PostgreSQL.

- [서비스 역할 분담](service-split.md) — 무엇을 어느 서비스에 둘지.
- [Caddy 경로 규칙 · 네트워크](request-routing.md) — 요청이 흐르는 길.
- [폴더 구조 · docker-compose](compose-layout.md) — 파일 배치와 compose 뼈대.
- [로그인은 Spring Boot 한 곳](auth-ownership.md) — 인증 코드 이전.
- [설정 체크리스트](setup-checklist.md) — 매일 체크하며 따라가는 목록 (여기서 시작).
- [단계별 설정 순서](setup-runbook.md) — 12월 실행 순서.
- [영업본부 현황판 · 폴더 동기화](../sales-board.md) — 현황판이 Postgres·sync 엔드포인트와 붙는 구조 (TEMP(D24) 포함).
