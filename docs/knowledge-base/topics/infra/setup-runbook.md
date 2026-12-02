---
id: 20261201-setup-runbook
title: 단계별 설정 순서 (12월 마일스톤)
tags: [infra, docker, ops]
created: 2026-12-01
updated: 2026-12-01
related: [20261201-compose-layout, 20261201-auth-ownership, 20261201-service-split]
summary: 로컬 compose부터 사내 서버 이전까지 날짜·완료 기준·위험이 있는 실행 순서.
---

# 단계별 설정 순서 (12월 마일스톤)

> Summary: 로컬 compose부터 사내 서버 이전까지 날짜·완료 기준·위험이 있는 실행 순서.

## Context
담당·위험 책임: 케이디(1인). 사내 서버 설치 목표 2026-12-12(`사내_서버_사양_제안_v0.md`), 파일럿 2027-01 중순.
원칙: 한 단계씩 "눈으로 확인되는 완료 기준"을 통과한 뒤 다음으로.

## 순서
| # | 기한 | 할 일 | 완료 기준 |
|---|---|---|---|
| 0 | 12-02 | git 커밋 후 모노레포로 정리 (`web/`, `db/`, `infra/`). `git mv` 사용 | 기존 `npm run dev`, `setup-dev.ps1` 그대로 동작 |
| 1 | 12-02 | `infra/` compose에 **db + web + caddy**만. web Dockerfile, `output: "standalone"`. Caddyfile `localhost { tls internal }` | `https://localhost` 에 로그인 화면 |
| 2 | 12-03 | Spring Boot 생성(start.spring.io: Web, Security, JDBC 또는 JPA, PostgreSQL, Validation, Actuator, Session JDBC). `GET /api/health` | `curl -k https://localhost/api/health` → 200 (Caddy 경유) |
| 3 | 12-04 | api가 `vos_app` 계정으로 DB 읽기: `GET /api/teams` | 화면 하나가 `lib/org.ts` 대신 API 데이터 표시 |
| 4 | 12-05~08 | 로그인 이전 (V4 마이그레이션 + auth API + Next actions 교체) | 로그인 → api 컨테이너 재시작 → 로그인 유지. 5회 실패 잠김 확인 |
| 5 | 12-09~10 | worker 뼈대: `job` 폴링(`FOR UPDATE SKIP LOCKED`) + heartbeat | API로 넣은 job이 10초 안에 `done` |
| 6 | 12-11 | 백업 · 복구 시험 (기존 `backup.sh`) | 새 DB 복구 후 표 수 · 행 수 일치 |
| 6b | 12-08 | 인증서 방식 결정(A 사내 DNS-01 / B 공개 포트포워딩) + 허브웹 `os` A 레코드 요청 + DNS API 확인 | 허브웹 회신, 방식 확정 |
| 7 | 12-12 | 사내 서버: Ubuntu 24.04 + Docker + git clone + 서버용 `.env` + `docker compose up -d` (Caddy 443) | 다른 PC에서 https://os.vision119.com 로그인, 브라우저 경고 없음 |
| 8 | 12-15~19 | worker NAS 읽기 전용 연결 + 파일명 색인 | 파일명 검색 1초 이내 |

## 매일 쓰는 명령 (infra 폴더에서)
| 하고 싶은 것 | 명령 |
|---|---|
| 전부 켜기 | `docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d --build` |
| 로그 보기 | `docker compose logs -f api` |
| 마이그레이션 | `docker compose run --rm flyway migrate` |
| 한 서비스만 다시 빌드 | `docker compose up -d --build web` |
| 끄기 (데이터 유지) | `docker compose down` (`-v` 붙이면 DB 삭제 — 쓰지 말 것) |

개발 중 화면은 컨테이너 대신 `npm run dev`(3000)로 빠르게 고치고, API만 컨테이너로 띄워도 된다. 이때 Next.js의 `API_INTERNAL_URL=http://localhost:8081` 처럼 api 포트를 dev 파일에서만 연다.

## 위험 · 지표
| 위험 | 신호 | 대응 |
|---|---|---|
| Spring Boot 학습 시간 (D22) | 2번이 12-04까지 안 끝남 | 3번 범위를 조회 1개로 축소, 로그인 이전을 1주 미룸 |
| 마이그레이션 두 군데 실행 | Flyway checksum 오류 | Spring `SPRING_FLYWAY_ENABLED=false` 유지, flyway 컨테이너만 |
| 메모리 (JVM + PG + Next + Python) | 서버 32GB 중 사용 > 70% | `mem_limit` 조정, `docker stats` 주 1회 기록 |
| 서버 1대 = 단일 장애점 | — | 6번 복구 시험 통과 전 실제 데이터 금지 |
| 인증서 발급 막힘 (허브웹 DNS API 없음) | 12-08까지 회신 없음 | acme-dns 위임, 그래도 안 되면 파일럿 동안 `tls internal` + 루트 인증서 배포 |
| Next 16 standalone 동작 차이 | 1번에서 정적 파일 404 | Next 문서 확인, 안 되면 `next start` 이미지로 임시 |

## Related
- [폴더 구조 · compose](compose-layout.md) — prerequisite: 각 단계에서 만드는 파일.
- [로그인은 Spring Boot 한 곳](auth-ownership.md) — see-also: 4번 상세.
- [서비스 역할 분담](service-split.md) — see-also: 3·5번에서 무엇을 어디에 둘지.
