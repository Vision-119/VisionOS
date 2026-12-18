---
name: log-update
description: Record a decision, piece of work, setting change or problem in the VISION OS team's Notion 「업데이트 로그」 database so teammates can see what changed and why. Use when the user says "기록해줘", "로그 남겨", "문서화", "업데이트 로그", "/log-update", or right after a decision is made or a task is finished in the VISION OS project and the user agrees to log it.
---

# log-update — VISION OS 업데이트 로그 남기기

Adds one row to the Notion database **📝 업데이트 로그** under the **VISION OS** page. One row = one decision, task, setting change or problem. Teammates (frontend and backend) read it to learn what changed and why.

## Before writing

1. Find the database: search Notion for "업데이트 로그" (under the VISION OS page) and fetch it to read its properties. If it is missing or the Notion connection reaches a different workspace, stop and tell the user — do not create a new database.
2. Collect what happened from the conversation (and `git log -5 --oneline` if you are in the repo). If more than one thing happened, make one row each.
3. Show the user the row(s) you will write — 이름 · 종류 · 분야 · 날짜 · 본문 — and wait for "ok". Write only after confirmation.

## The row

| Property | How to fill |
|---|---|
| 이름 | One line, what changed, in Korean. Lead with the result, not the process: "공유 설정을 DB로 이전" not "공유 설정 작업함". |
| 종류 | 결정 (a choice that constrains future work) · 작업 (something built or fixed) · 설정 (account, tool, environment set up or changed) · 문제 (a bug or incident and its fix) |
| 분야 | Any of 프론트 · 백엔드 · DB · 인프라 · 디자인 · 보안. Pick every area a teammate would filter by; login work is usually 프론트 + 보안. |
| 날짜 | Today, YYYY-MM-DD |
| 상태 | 완료 if done; 진행 중 if started; 보류 if parked |
| 진행자 | The user (or who they name) |
| 커밋/PR | GitHub link if there is one |
| 비고 | Optional short note |

Page body, short:
```
무엇: one or two sentences
이유: one or two sentences — for 결정, also what was rejected and why
영향: what teammates must know or do differently (commands, file paths, new rules)
관련: file paths, related 문서 pages, earlier log rows
```

## Rules

- Korean, plain words, no filler. Dates YYYY-MM-DD. Proper nouns as written (부서명, 서비스명).
- **Never write secrets or personal data**: no passwords, keys, tokens, connection strings, `.env` values, phone numbers, salary/contract details. Write where a secret lives ("비밀번호 관리자", "Vercel 환경 변수 DATABASE_URL") — never the value. If the conversation contains a secret, leave it out silently.
- A decision that changes how the team works (a rule, a structure, a tool) should also be reflected in the matching 「📚 문서」 page — after writing the row, offer to run **log-setup** for that page.
- If a row for the same thing already exists today, update it instead of adding a duplicate.

## After writing

Reply with the row's title and link, in one or two lines.
