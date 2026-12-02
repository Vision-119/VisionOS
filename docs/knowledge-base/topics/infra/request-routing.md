---
id: 20261201-request-routing
title: Caddy 경로 규칙 · HTTPS · 네트워크
tags: [infra, docker]
created: 2026-12-01
updated: 2026-12-01
related: [20261201-service-split, 20261201-compose-layout, 20261201-auth-ownership]
summary: Caddy가 HTTPS와 경로(/api → Spring Boot, 나머지 → Next.js)를 모두 맡는 구조, 인증서 방식, 내부 네트워크 분리.
---

# Caddy 경로 규칙 · HTTPS · 네트워크

> Summary: Caddy가 HTTPS와 경로(/api → Spring Boot, 나머지 → Next.js)를 모두 맡는 구조, 인증서 방식, 내부 네트워크 분리.

## Context
2026-12-01 사용자 결정: Tailscale은 쓰지 않는다. 정문은 Caddy 하나 — HTTPS(인증서)와 경로 나누기를 모두 Caddy가 맡는다.
화면과 API를 **같은 주소(같은 origin)** 로 묶어서 CORS 설정이 필요 없고, Spring Boot 세션 쿠키가 그대로 붙는다.

## 요청 흐름
```
브라우저 ──https──> Caddy :443 (인증서 · 경로)
                     ├─ /api/*  → api:8080 (Spring Boot)
                     └─ 나머지   → web:3000 (Next.js)
Next.js 서버 코드 ──http://api:8080 (내부망, 쿠키 전달)──> Spring Boot
Spring Boot ──> db:5432 <── Python worker (job 테이블 폴링)
```

## Caddyfile
```caddy
{
	email admin@vision119.com     # 인증서 만료 안내 받을 주소 (확인 필요)
}

os.vision119.com {
	# 인증서 방식은 아래 "인증서" 표에서 하나 선택
	encode zstd gzip
	request_body {
		max_size 50MB        # 분납서 PDF 업로드 여유
	}

	handle /api/* {
		reverse_proxy api:8080   # /api 접두사를 지우지 않음 → Spring 컨트롤러도 /api/... 로 매핑
	}

	handle {
		reverse_proxy web:3000
	}

	header {
		-Server
		Strict-Transport-Security "max-age=31536000"
	}
}

# 개발 PC
localhost {
	tls internal
	handle /api/* {
		reverse_proxy api:8080
	}
	handle {
		reverse_proxy web:3000
	}
}
```
- `/actuator/*`는 Caddy에 노출하지 않는다 (상태 확인은 내부망에서만).
- Microsoft(Entra) 보조 로그인은 https 주소가 필요 → Caddy가 https를 주므로 해결. 리디렉션 URI = `https://os.vision119.com/api/login/oauth2/code/azure`.

## 인증서 (하나 선택 — 확인 필요)
| 방식 | 어떻게 | 조건 | 판단 |
|---|---|---|---|
| A. 사내 전용 + DNS 검증 (추천) | 허브웹에 `os` A 레코드 → 서버 사내 IP. Caddy가 Let's Encrypt **DNS-01**로 인증서 자동 발급 | 허브웹 DNS API 필요. 없으면 `_acme-challenge.os` CNAME을 API 있는 DNS로 위임(acme-dns), Caddy 빌드에 DNS 플러그인 | 포트 개방 0 (D14 유지). 사무실 밖에서는 접속 불가 |
| B. 공개 인터넷 | 공유기 443(+80) → 서버 포트포워딩, Caddy가 자동 발급 | 고정 공인 IP, 허브웹 A 레코드 → 공인 IP | 가장 쉬움 + 외부·모바일 가능. **서버가 인터넷에 노출 → D14(인바운드 0) 변경 필요**, 로그인 잠김·MFA·패치 필수 |
| C. 사내 CA | `tls internal` | 모든 PC·폰에 Caddy 루트 인증서 설치 | 개발·임시만. 설치 안 한 기기는 경고 화면 |

## 네트워크 분리
| 네트워크 | 속한 서비스 | 의미 |
|---|---|---|
| `edge` | caddy, web, api | 정문에서 닿는 곳 |
| `backend` (internal) | api, worker, db | 정문·인터넷에서 안 닿음 |

- 호스트에 포트를 여는 건 **caddy 하나**(443, 80). db 포트는 개발 PC에서만 `127.0.0.1:5432`(DBeaver용).
- web은 db에 닿지 못한다 → Next.js에서 DB 직접 접속이 구조적으로 불가능 (규칙 3 강제).

## Related
- [서비스 역할 분담](service-split.md) — prerequisite: 왜 web/api/worker로 나누는지.
- [폴더 구조 · compose](compose-layout.md) — see-also: 위 네트워크를 정의하는 compose 파일.
- [로그인은 Spring Boot 한 곳](auth-ownership.md) — supports: 같은 origin이어야 세션 쿠키가 단순해짐.
