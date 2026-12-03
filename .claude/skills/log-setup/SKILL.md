---
name: log-setup
description: Keep the VISION OS setup and architecture documentation current — the Notion 「📚 문서」 pages (아키텍처, 개발환경 설정, 계정·접근 지도, Docker·배포, web 구조, DB 스키마 …) and, when working in the repo, the matching files in docs/ and the READMEs — so a new teammate can learn the stack and set it up step by step. Use when the user says "셋업 문서", "setup 기록", "아키텍처 정리", "/log-setup", after installing or configuring a tool, account or service, or after a change to the stack, folders, environment variables or deployment.
---

# log-setup — VISION OS 셋업 · 아키텍처 문서 갱신

Answers a teammate's questions: **What is our stack? How is it wired? How do I set it up myself? Which accounts exist and whom do I ask?**

Documents live in two places:
- **Notion 「📚 문서」 database** under the VISION OS page — what the team reads.
- **The repo** (`README.md`, `db/README.md`, `api/README.md`, `worker/README.md`, `docs/knowledge-base/`) — the source for anything a developer needs next to the code. When you can edit the repo, update it there too and put its path in the Notion page's 「저장소 경로」.

## Steps

1. Find the database: search Notion for "문서" under the VISION OS page and fetch it. If it is missing or the connection reaches a different workspace, stop and tell the user.
2. Decide which page(s) the change belongs to:

   | Change | Page |
   |---|---|
   | New service, how services talk, where something runs | 아키텍처 |
   | Tool to install, command to run, env variable added/renamed | 개발환경 설정 |
   | Account created, owner changed, access process | 계정 · 접근 지도 |
   | Deploy target, branch flow, domain, Docker/Caddy | Docker · 배포 |
   | Folder structure, menu, screen rules | web 구조 / 화면 · 메뉴 규칙 |
   | Colors, tokens | 컬러 시스템 |
   | Tables, migrations, DB accounts | DB 스키마 · ERD |
   | Spring Boot / Python worker | api / worker |

   If nothing fits, propose a new page (분류 · 분야) and ask first.
3. Fetch the page, change **only the outdated parts**, and keep its structure. Setup steps are numbered and each step says how to check it worked ("`docker version` 에 server 버전이 보이면 성공").
4. Set **최종 확인일** to today.
5. Show the user a short diff (before → after) and wait for "ok" before saving.
6. Offer to add a 「업데이트 로그」 row (종류 = 설정 or 결정) via **log-update** if the change is something teammates should notice.

## The account map (계정 · 접근 지도)

One row per service: 서비스 · 용도 · 관리(누가 소유) · 접근 요청(누구에게, 어떻게). End with "비밀번호·키는 비밀번호 관리자에만 있습니다."

## Rules

- **Never write secrets**: passwords, API keys, client secrets, tokens, connection strings, `.env` values, recovery codes. Environment variables are documented by **name and purpose only** ("`DATABASE_URL` — 앱이 쓰는 DB 주소 (Transaction pooler, 포트 6543). 값은 케이디에게 요청").
- No personal data (phone numbers, personal emails, salary, contracts). Work roles and team names are fine.
- Korean, plain words. Commands in code blocks, exactly as typed. Paths as they are in the repo.
- Write for someone joining tomorrow: start from what they must install, end with how they know it works.
- Do not publish the page to the web.

## After writing

Reply with which pages changed (links) and one line on what changed in each.
