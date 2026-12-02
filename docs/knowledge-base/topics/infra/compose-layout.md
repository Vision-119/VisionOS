---
id: 20261201-compose-layout
title: 폴더 구조 · docker-compose 구성
tags: [infra, docker, ops]
created: 2026-12-01
updated: 2026-12-02
related: [20261201-request-routing, 20261201-setup-runbook]
summary: 모노레포 폴더 구조, compose 서비스 6개, Dockerfile 3종 뼈대.
---

# 폴더 구조 · docker-compose 구성

> Summary: 모노레포 폴더 구조, compose 서비스 6개, Dockerfile 3종 뼈대.

## Context
**2026-12-02 적용 완료 (런북 0단계).** 실제와 아래 제안의 차이:
- `db/` 에는 `vision-os-db` 폴더를 **통째로** 옮김 (스키마는 `db/db/migration`). `db/` 단독 실행·스크립트가 그대로 동작하도록.
- `infra/docker-compose.yml` 은 db 를 `include:` 로 가져옴 (db 정의를 복사하지 않음). api · worker 는 주석으로 자리만.
- `docker-compose.dev.yml` 은 아직 없음 (db 포트는 db/docker-compose.yml 에서 127.0.0.1 로만 열림).
- `edge`/`backend` 네트워크 분리는 api 를 붙일 때(2단계) 적용 — 지금은 web 이 DB에 접속하지 않음.
- 환경값: `infra/.env` (Caddy·web), `db/.env` (DB 비밀번호).

2026-12-01 기록: 화면 코드는 `vision119-os/`(Next.js 16), DB는 `vision119-os/data/vision-os-db/`(PostgreSQL 17 + Flyway) — DB 폴더가 화면 저장소의 `data/` 안에 들어가 있음. 서버에는 **하나의 저장소를 git으로 받아 `docker compose up`** 하는 것이 목표이므로 아래처럼 정리한다(제안, 이동 전 확인).

## 목표 폴더 구조 (모노레포)
```
vision-os/
  web/        ← 지금의 vision119-os (Next.js)
  api/        ← Spring Boot (Java 21, Gradle)
  worker/     ← Python 3.12 작업 서버
  db/         ← 지금의 data/vision-os-db 의 db/ · scripts/
  infra/
    docker-compose.yml        ← 운영·개발 공통
    docker-compose.dev.yml    ← 개발 PC만 (db 포트, 핫리로드)
    Caddyfile
    .env.example              ← .env 는 PC·서버 각각, git 금지
  docs/knowledge-base/
```

## docker-compose.yml (뼈대)
```yaml
name: visionos
services:
  caddy:
    image: caddy:2
    restart: always
    ports: ["443:443", "80:80"]       # Caddy가 HTTPS 담당. 80은 http→https 이동용
    volumes:
      - ./Caddyfile:/etc/caddy/Caddyfile:ro
      - caddy_data:/data              # 인증서 보관 — 지우면 재발급(발급 횟수 제한 주의)
      - caddy_config:/config
    depends_on: [web, api]
    networks: [edge]

  web:
    build: ../web
    restart: always
    environment:
      API_INTERNAL_URL: http://api:8080   # 서버 컴포넌트 → API (내부망)
    networks: [edge]

  api:
    build: ../api
    restart: always
    environment:
      SPRING_DATASOURCE_URL: jdbc:postgresql://db:5432/${DB_NAME}
      SPRING_DATASOURCE_USERNAME: vos_app
      SPRING_DATASOURCE_PASSWORD: ${DB_APP_PASSWORD}
      SPRING_FLYWAY_ENABLED: "false"      # 마이그레이션은 flyway 컨테이너 하나만
      JAVA_TOOL_OPTIONS: -XX:MaxRAMPercentage=75
    mem_limit: 3g
    depends_on: { db: { condition: service_healthy } }
    networks: [edge, backend]

  worker:
    build: ../worker
    restart: always
    environment:
      DATABASE_URL: postgresql://vos_worker:${DB_WORKER_PASSWORD}@db:5432/${DB_NAME}
    volumes:
      - nas_readonly:/mnt/nas:ro          # 읽기 전용 (D3)
      - nas_auto:/mnt/auto                # 「자동화」 폴더만 쓰기
    depends_on: { db: { condition: service_healthy } }
    networks: [backend]

  db:      # data/vision-os-db/docker-compose.yml 의 db 그대로 (ports 는 dev 파일로 이동)
  flyway:  # 그대로 (profiles: [tools])

networks:
  edge:
  backend:
    internal: true

volumes:
  pgdata:
  caddy_data:
  caddy_config:
  nas_readonly:   # 서버: driver local, type cifs, o=ro,... (자격 증명은 .env)
  nas_auto:
```

## Dockerfile 뼈대
**web** — `next.config.ts`에 `output: "standalone"` 추가 필요. Next 16이라 옵션 이름·동작은 `node_modules/next/dist/docs/`에서 먼저 확인(AGENTS.md 규칙).
```dockerfile
FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
USER node
EXPOSE 3000
CMD ["node", "server.js"]
```
**api**
```dockerfile
FROM eclipse-temurin:21-jdk AS build
WORKDIR /src
COPY . .
RUN ./gradlew bootJar --no-daemon

FROM eclipse-temurin:21-jre
COPY --from=build /src/build/libs/*.jar /app.jar
USER 1000
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "/app.jar"]
```
**worker** — HTTP 포트 없음. 상태는 DB heartbeat로 확인.
```dockerfile
FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
USER 1000
CMD ["python", "-m", "worker"]
```

## 주의
- `.env`, `data/staff.json`(개인정보)은 이미지에 들어가지 않게 각 폴더에 `.dockerignore` 작성.
- 개발 PC(Windows Docker Desktop)에서는 RaiDrive Z:가 컨테이너에 안 보일 수 있음 → 개발 중엔 샘플 폴더 복사본을 `nas_readonly`로 바인드.

## Related
- [Caddy 경로 규칙](request-routing.md) — prerequisite: caddy · 네트워크 설계 이유.
- [단계별 설정 순서](setup-runbook.md) — see-also: 이 파일들을 만드는 순서.
