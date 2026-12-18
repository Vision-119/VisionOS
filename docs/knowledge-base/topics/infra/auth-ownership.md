---
id: 20261201-auth-ownership
title: 로그인은 Spring Boot 한 곳
tags: [auth, backend]
created: 2026-12-01
updated: 2026-12-01
related: [20261201-service-split, 20261201-request-routing]
summary: 지금 Next.js에 있는 로그인 코드를 Spring Boot로 옮기는 이유와 순서.
---

# 로그인은 Spring Boot 한 곳

> Summary: 지금 Next.js에 있는 로그인 코드를 Spring Boot로 옮기는 이유와 순서.

## Context
2026-12-01 현재 화면 저장소에 로그인 구현이 있음: `lib/password.ts`(scrypt), `lib/auth.ts`(HMAC 서명 쿠키 `v119_session`), `lib/db.ts`(메모리 저장 — 재시작하면 비밀번호 사라짐), `lib/microsoft.ts`, `lib/mailer.ts`(nodemailer), `proxy.ts`(쿠키 유무로 이동).
D21 · D22는 로그인을 Spring Security에 둔다. **두 곳에 두면** 비밀번호 규칙·잠김·감사 기록이 갈라지고, 외부 판매 시 보안 점검 대상이 두 배가 된다.

## 다행인 점
비밀번호 해시가 메모리에만 있으므로 **옮길 데이터가 없다**. 이전 비용 = 코드만.

## 이전 후 모습
| 역할 | 위치 |
|---|---|
| 비밀번호 해시 (argon2id) · 5회 실패 10분 잠김 · 재설정 토큰 | Spring Boot + DB (`app_user`에 칸 추가 = V4 마이그레이션) |
| 세션 | Spring Session JDBC (세션이 DB에 저장 → 컨테이너 재시작해도 유지), httpOnly 쿠키 |
| Microsoft 365 보조 로그인 | Spring Security OAuth2 Client (Entra). 리디렉션 URI는 Caddy 뒤 주소 `/api/login/oauth2/code/...` |
| 임시 비밀번호 · 재설정 메일 | Spring Boot가 job 등록 → Python이 SMTP 발송 |
| 화면의 로그인 확인 | Next.js 서버 코드가 `GET http://api:8080/api/me`에 쿠키를 전달해 사용자 받음 |
| `proxy.ts` | 그대로 둠 (쿠키 **유무**만 보고 /login 으로 보냄). 쿠키 이름만 Spring 세션 쿠키로 변경 |

## 순서
1. Spring Boot: `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/me`, `POST /api/auth/first-login`.
2. Next.js `(auth)/actions.ts`: 직접 검증 대신 API 호출, 응답의 `Set-Cookie`를 브라우저로 전달.
3. `lib/auth.ts`의 `getSession()` → `/api/me` 호출로 교체. `requireUser()` 시그니처는 유지 → 화면 코드 수정 최소.
4. 삭제: `lib/password.ts`, `DEMO_PASSWORD`, `SESSION_SECRET` 기본값 `"dev-only-insecure-secret"`, `nodemailer`.
5. ~~`data/staff.json` → DB `app_user` 로 가져오는 1회 스크립트~~ **완료 (2026-12-11)**: V7 마이그레이션 + `tools/staff-import`. 지금은 Next.js 가 `app_user.password_hash`(scrypt)·`user_membership`·`user_role` 을 직접 읽는다 (`web/src/lib/repo/users.ts`). Spring Boot 로 옮길 때 같은 표를 쓰고, scrypt 해시는 확인 후 argon2id 로 다시 저장하거나 비밀번호 초기화.

## 주의
- 같은 origin(Caddy)이라 CSRF 방어가 필요: Spring Security CSRF 토큰(쿠키→헤더 방식) 사용.
- 쿠키 `Secure`: Caddy https 뒤에서 Spring이 원래 프로토콜을 알도록 `server.forward-headers-strategy=framework`.

## Related
- [서비스 역할 분담](service-split.md) — prerequisite: 결정은 Spring Boot에 둔다는 규칙.
- [Caddy 경로 규칙](request-routing.md) — supports: 같은 주소라서 쿠키·CORS가 단순.
