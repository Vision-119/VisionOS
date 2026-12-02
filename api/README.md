# api — Spring Boot (담당: 백엔드)

비어 있는 자리입니다. 여기에 Spring Boot 프로젝트를 만듭니다.

- 만들기: start.spring.io → Java 21, Gradle, 의존성 Web · Security · JDBC(또는 JPA) · PostgreSQL · Validation · Actuator · Session JDBC
- 컨트롤러 경로는 `/api/...` (Caddy가 `/api/*`를 접두사 그대로 넘김)
- DB 접속 계정은 `vos_app` (삭제 불가, `deleted_at` 사용). 스키마는 `../db/db/migration` (Flyway) — **Spring에서 Flyway 실행 끄기** (`SPRING_FLYWAY_ENABLED=false`)
- 첫 목표: `GET /api/health` → `curl -k https://localhost/api/health` 가 200
- 실행 연결: `../infra/docker-compose.yml`의 `api` 서비스 주석 해제, `../infra/Caddyfile`의 `/api/*` 블록 주석 해제

참고: `../docs/knowledge-base/topics/infra/` — service-split, auth-ownership, compose-layout (Dockerfile 뼈대 포함)
