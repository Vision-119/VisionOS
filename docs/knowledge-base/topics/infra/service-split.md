---
id: 20261201-service-split
title: 서비스 역할 분담 (Next.js · Spring Boot · Python)
tags: [infra, backend]
created: 2026-12-01
updated: 2026-12-01
related: [20261201-request-routing, 20261201-auth-ownership]
summary: 어떤 기능을 어느 서비스에 둘지 정하는 규칙과 기능별 배치표.
---

# 서비스 역할 분담 (Next.js · Spring Boot · Python)

> Summary: 어떤 기능을 어느 서비스에 둘지 정하는 규칙과 기능별 배치표.

## Context
근거: 기술 결정 D5(작업 큐), D7(메일), D21(로그인), D22(백엔드 = Spring Boot), D23(AI = Claude, 서버 = 데이터 보관).
새 기능을 만들 때마다 이 규칙으로 위치를 정한다.

## 판단 규칙 (3줄)
1. **누가 · 무엇을 · 해도 되는지 "결정"** 하는 코드 → Spring Boot. (권한, 업무 규칙, 단계 판정, 상태 변경)
2. **파일을 만지거나 2초 넘게 걸리는** 일 → Python 작업 서버. Spring Boot가 `job` 행을 넣고, Python이 처리 후 결과를 적는다. Python은 권한을 판단하지 않는다.
3. **화면을 그리는** 코드 → Next.js. DB 직접 접속 · 비밀번호 처리 · 메일 발송을 하지 않는다.

핵심: Python은 **사실**(이 폴더에 `101. 대금청구`가 생겼다)을 보고하고, Spring Boot가 **결정**(이 사업은 5단계)을 내린다. 같은 규칙을 두 언어에 두지 않는다.

## 기능별 배치
| 기능 | 위치 | 비고 |
|---|---|---|
| 로그인 · 세션 · 비밀번호 · 잠김 (D21) | Spring Boot | 지금 Next.js `lib/auth.ts` 등에 있음 → 이전 |
| 사용자 · 팀 · 권한 (`lib/org.ts`, `lib/permissions.ts`) | Spring Boot | Next.js는 API 결과만 표시 |
| 사업 · 요청함 · 서류 정보 · 제품 CRUD | Spring Boot | |
| 사업 단계 판정 (보드 0~7 규칙) | Spring Boot | 입력 = Python이 보낸 폴더 사실 |
| audit_log 기록 | Spring Boot | 앱 계정은 추가만 가능 |
| 날짜 비교 알림 (인증 · 직생 · MAS 만료) | Spring Boot `@Scheduled` | 발송은 job으로 Python |
| Z:/NAS 스캔 · 파일 색인 | Python | NAS 읽기 전용 |
| 글자 추출 (PDF · HWP · 엑셀, Tika) | Python | 민감 폴더 제외 |
| 분납서 PDF 파싱 | Python | 영업관리보드 파서 재사용 |
| 서류 템플릿 채우기 · 사진대지 | Python | 「자동화」 폴더에만 쓰기 |
| 메일(SMTP) · 텔레그램 발송 | Python | 재시도가 API를 막지 않게 (D7) |
| NAS 접근 로그 수집 | Python 또는 Fluent Bit | D15 |
| 화면 · 폼 · 표 | Next.js | `nodemailer` 의존성은 제거 대상 |

## 경계 계약
- Spring Boot ↔ Next.js: OpenAPI 명세 (`/api/**`).
- Spring Boot ↔ Python: DB `job` 테이블, 입력·출력은 고정 JSON. Python에 HTTP 포트 없음.

## Related
- [Caddy 경로 규칙](request-routing.md) — see-also: 각 서비스가 어떤 주소로 노출되는지.
- [로그인은 Spring Boot 한 곳](auth-ownership.md) — supports: 규칙 1의 첫 적용 사례.
