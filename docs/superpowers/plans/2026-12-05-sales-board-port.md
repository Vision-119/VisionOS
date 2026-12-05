# 영업본부 현황판 → VISION OS 웹 (실데이터) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the mock `/sales` board with the 「VS 영업본부 현황판」 backed by Postgres: list · detail · comments · new project from 분납서 PDF · Z: folder sync with stable linking.

**Architecture:** Pure rule modules (types/stages, PDF parser, folder matching) are ported from the artifact and unit-tested without a DB. One data file `web/src/lib/repo/projects.ts` is the only code that touches Postgres (`pg`, account `vos_app`), marked TEMP(D24) for replacement by the Spring Boot API. Screens are server components that call the repo; writes go through server actions and the sync route, all audited.

**Tech Stack:** Next.js 16 (App Router, Cache Components) · TypeScript · `pg` · `pdfjs-dist` (browser) · `vitest` · PostgreSQL 17 + Flyway (Docker, `db/`)

**Spec:** `docs/prompts/2026-12-05-sales-board-port-prompt.md` · Reference: `docs/reference/sales-board-artifact/index.html` (lines 711–737 rules, 1005–1031 parser, 1090–1138 sync)

## Decisions (2026-12-05, user approved)
1. Pilot runs on the company server; develop and test against local Docker Postgres (`db/`). The sync route is reached on the internal network only.
2. Portal users are not in the DB yet → `ensureAppUser(email, name)` upserts `app_user` on the first write by that user.
3. Reuse `project.nas_path` (made `UNIQUE` in V4) instead of a new `folder_path` column.
4. `project.stage` = index into the project's own `STG[type]` list (0-based). V4 rewrites the column comment.
5. The new board replaces `/sales`; detail at `/sales/projects/[id]`; form at `/sales/projects/new`.
6. Write = 영업본부 division + its sub-teams (기술영업팀 · 영업기획팀 · 홍보팀) + 관리자. Everyone else reads.
7. 발주처 → `organization` find-or-create by exact name, `org_type = 'government'`.

## Global Constraints
- Z:/NAS is read-only: no code in this work writes to the file system.
- No real projects, agencies, contact names or phone numbers in seeds, tests or fixtures — fake values only.
- Never show cost · 수수료 · 단가 · 마진 · 급여 on screen or in logs.
- Never commit `.env`, tokens, passwords. `SYNC_TOKEN` appears in `infra/.env.example` as a key name only.
- Do not edit `V1__`–`V3__`. Schema changes only in `db/db/migration/V4__project_folder_link.sql`.
- `web/src/lib/repo/projects.ts` first line: `// TEMP(D24): Spring Boot API 생기면 이 파일만 fetch(API_INTERNAL_URL)로 교체`
- Screens and actions call only the repo's exported functions — no SQL elsewhere.
- Every repo write also inserts one `audit_log` row (`user_id`, `action`, `target_table`, `target_id`, `detail`).
- Colors: existing `globals.css` tokens (`brand-*`, status, dept). Current stage / warnings use the status-progress (yellow) token.
- Folder opening: ① path copy (drive letter from a setting, default `Z:`) ② `visionfolder:` link. No server-side explorer.
- `client_contact` (실수요부서 담당자) is rendered only for users who pass `canWriteSales`.

## Review Focus
- **Folder disappears from a sync** (deleted, renamed to `999…`): the linked project stays; one `project_event` `folder_missing`; never deleted. → Task 4 test `missing folder keeps project`.
- **Sync payload with `ok:false` or empty `items`:** reject (HTTP 400), change nothing — otherwise every project would look "missing". → Task 4 test `empty payload is rejected`, Task 8 route test.
- **Same path written differently** (`\` vs `/`, trailing slash, NFD vs NFC Korean, case): treated as the same folder. → Task 4 test `path normalization`.
- **Ambiguous match** (two folders with the same number under one parent, or two with the same base name): no automatic link by step 3; fall through to candidate/new. → Task 4 test `ambiguous number does not link`.
- **Duplicate 계약번호 submitted twice quickly:** the DB partial unique index rejects the second insert; the form shows "이미 등록된 계약번호입니다" instead of a crash. → Task 6 test `createProject rejects duplicate contract_no`.

---

## File Structure

| File | Responsibility |
|---|---|
| `db/db/migration/V4__project_folder_link.sql` | New columns, indexes, `sync_state`, comments + artifact→schema mapping table |
| `web/vitest.config.ts`, `web/package.json` | Test runner (`npm test`), deps `pg`, `@types/pg`, `pdfjs-dist`, `vitest` |
| `web/src/lib/sales/rules.ts` | `TYPES`, `TABS`, `TAB_OF`, `STG`, `LEAD`, type mapping ↔ schema, labels |
| `web/src/lib/parse/bunnap.ts` | `joinItems`, `parseContract`, `ymd` (pure) + `pdfText(file)` (browser) |
| `web/src/lib/sales/folderSync.ts` | Path helpers + `planSync()` — pure 5-step matching producing a list of actions |
| `web/src/lib/pg.ts` | Server-only `Pool` from `DATABASE_URL`; `type Db` |
| `web/src/lib/repo/projects.ts` | All SQL: list/get/create/comment/sync/link + `ensureAppUser`, `findOrCreateOrg`, audit |
| `web/src/lib/permissions.ts` | + `canWriteSales(user)` |
| `web/src/app/(main)/(dept)/sales/(division)/page.tsx` | Board (replaces mock) |
| `web/src/app/(main)/(dept)/sales/(division)/projects/[id]/page.tsx` | Detail |
| `web/src/app/(main)/(dept)/sales/(division)/projects/new/page.tsx` | New project form |
| `web/src/app/(main)/(dept)/sales/(division)/_components/*` | `BoardFilters`, `ProjectRow`, `StageFlow`, `FolderActions`, `CommentForm`, `NewProjectForm`, `KpiStrip` |
| `web/src/app/(main)/(dept)/sales/(division)/actions.ts` | Server actions: `createProjectAction`, `addCommentAction`, `linkCandidateAction` |
| `web/src/app/api/sync/folders/route.ts` | `POST` sync receiver |
| `web/src/lib/menu.ts` | 영업본부 screens: `""` = 사업 현황판, `projects/new` = 새 사업 등록 (built) |
| `infra/.env.example` | `SYNC_TOKEN=`, `DATABASE_URL=` key names |
| `docs/knowledge-base/topics/sales-board.md`, `INDEX.md` | New note + registry line |

Tests live next to code as `*.test.ts`.

---

### Task 1: Rules module + test runner

**Files:**
- Create: `web/vitest.config.ts`, `web/src/lib/sales/rules.ts`, `web/src/lib/sales/rules.test.ts`
- Modify: `web/package.json` (devDeps `vitest`; deps `pg`, `pdfjs-dist`; devDeps `@types/pg`; script `"test": "vitest run"`)

**Interfaces:**
- Produces:
  - `type ArtifactType = 'nap'|'proc'|'cons'|'svc'|'gen'`; `type TabKey = 'nap'|'gong'|'svc'|'gen'`; `type BoardStatus = 'run'|'lead'|'done'`
  - `TYPES: Record<ArtifactType,{n:string;d:string}>`, `TABS: [TabKey,string,string][]`, `TAB_OF: Record<ArtifactType,TabKey>`
  - `type Stage = {n:string; d:[string,string][]}`; `STG: Record<ArtifactType,Stage[]>`; `LEAD: Stage[]` — values copied verbatim from the artifact lines 711–727
  - `toSchema(t: ArtifactType): {biz_type: 'delivery'|'procure_delivery'|'construction'|'service'; case_code: '2'|null}`
  - `fromSchema(biz_type: string, case_code: string|null): ArtifactType`
  - `stagesOf(type: ArtifactType, status: BoardStatus): Stage[]` (LEAD when `lead`)

- [ ] **Step 1: Write failing tests** — `toSchema('gen')` → `{biz_type:'construction', case_code:'2'}`; `toSchema('nap').biz_type === 'delivery'`; `fromSchema('construction','2') === 'gen'`; `fromSchema('construction',null) === 'cons'`; round-trip every key; `STG.proc.length === 6`; `STG.nap[0].n === '견적'`; `TAB_OF.cons === 'gong'`; `stagesOf('nap','lead') === LEAD`.
- [ ] **Step 2:** `cd web && npm install -D vitest @types/pg && npm install pg pdfjs-dist` then `npm test` → FAIL (module not found).
- [ ] **Step 3:** Implement `rules.ts` (constants verbatim; mapping per Decisions/spec §5: `nap→delivery`, `proc→procure_delivery`, `cons→construction`, `svc→service`, `gen→construction + case_code '2'`). `vitest.config.ts`: `environment: 'node'`, `include: ['src/**/*.test.ts']`, alias `@` → `./`.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `feat(sales): port board rules and add vitest`.

---

### Task 2: 분납서 parser

**Files:**
- Create: `web/src/lib/parse/bunnap.ts`, `web/src/lib/parse/bunnap.test.ts`

**Interfaces:**
- Consumes: `ArtifactType` (Task 1)
- Produces:
  - `type TextItem = {str: string; transform: number[]; width?: number; hasEOL?: boolean}`
  - `joinItems(items: TextItem[]): string`
  - `type Parsed = {cno: string; cdate: string; name: string; client: string; contractor: string; due: string; cperson?: string; cphone?: string; warranty: string; type: ArtifactType|''}`
  - `parseContract(raw: string): Parsed` · `ymd(s: string): string`
  - `pdfText(file: File): Promise<string>` (browser only; dynamic `import('pdfjs-dist')`, worker from the package, never uploads)
  - `isScanned(text: string): boolean` → `text.replace(/\s/g,'').length < 20`

- [ ] **Step 1: Write failing tests** with a fake 납품요구서 text (invented 기관 「가상시청」, 계약자 「(주)테스트전자」, 번호 `R25TB0000001`, 담당자 「홍길동, 000-0000-0000」):
  - `parseContract(sample).cno === 'R25TB0000001'`, `.cdate === '2026-03-04'`, `.type === 'proc'`, `.client === '가상시청'`, `.due === '2026-04-30'`
  - letters spread by spaces (`납 품 요 구 번 호`) still match
  - `ymd('2026. 3. 4') === '2026-03-04'`, `ymd('') === ''`
  - contract text with `공사명` and no 납품요구서 → `.type === 'cons'`; `용역명` → `'svc'`
  - `parseContract('')` returns all-empty fields, no throw
  - `isScanned('  \n ') === true`
  - `joinItems` inserts `\n` when y jumps > half height and a space when x gap > quarter height
- [ ] **Step 2:** `npm test -- bunnap` → FAIL.
- [ ] **Step 3:** Port lines 1011–1031 as typed functions; `pdfText` uses `pdfjs-dist` `getDocument({data})`, `getTextContent()`, pages joined by `\n`.
- [ ] **Step 4:** `npm test -- bunnap` → PASS.
- [ ] **Step 5:** Commit `feat(sales): port 분납서 parser with tests`.

---

### Task 3: V4 migration

**Files:**
- Create: `db/db/migration/V4__project_folder_link.sql`

**Interfaces:**
- Produces (columns on `project`): `nas_path` UNIQUE · `folder_link text NOT NULL DEFAULT 'pending' CHECK (folder_link IN ('pending','linked','candidate'))` · `folder_seen_at timestamptz` · `source text CHECK (source IN ('web','folder'))` · `contract_no text` + `CREATE UNIQUE INDEX project_contract_no_uq ON project(contract_no) WHERE contract_no IS NOT NULL AND deleted_at IS NULL` · `client_contact jsonb` · `candidate_path text` (folder proposed by step 4)
- Table `sync_state (source text PRIMARY KEY, last_at timestamptz NOT NULL)`; grant `SELECT, INSERT, UPDATE` to `vos_app`.
- `COMMENT ON COLUMN project.stage IS '유형별 단계 목록(STG[type])의 0부터 번호 — web/src/lib/sales/rules.ts'`
- Header comment = mapping table (spec §5) + `basic_info` keys used by the web: `folder_no`, `dept`, `tag`, `lead` (true = 영업 중), `docs` (`{"<stage>-<doc>": true}`), `owner_label`.

- [ ] **Step 1:** Write the SQL.
- [ ] **Step 2:** `cd db && docker compose run --rm flyway migrate` → `Successfully applied 1 migration … v4`.
- [ ] **Step 3:** `docker compose run --rm flyway info` → V1–V4 `Success`. Insert two rows with the same `contract_no` as `vos_app` in `psql` → second fails with `project_contract_no_uq`.
- [ ] **Step 4:** Commit `feat(db): V4 project folder link columns`.

---

### Task 4: Folder sync planner (pure)

**Files:**
- Create: `web/src/lib/sales/folderSync.ts`, `web/src/lib/sales/folderSync.test.ts`

**Interfaces:**
- Consumes: `ArtifactType`, `BoardStatus`, `stagesOf` (Task 1)
- Produces:
  - `type ZItem = {path: string; name: string; num: string; type: ArtifactType; client: string; dept?: string; suffix?: string; subs?: string[]; vosProjectId?: string}`
  - `type ZPayload = {ok: boolean; at: string; count?: number; items: ZItem[]}`
  - `type KnownProject = {id: string; nasPath: string|null; folderLink: 'pending'|'linked'|'candidate'; contractNo: string|null; client: string; name: string; type: ArtifactType; status: BoardStatus}`
  - Helpers exported for reuse: `zN, zPar, zLast, zNum, zBase, zSuf, zKey`
  - `folderState(item: ZItem): {status: BoardStatus; stage: number; docs: Record<string, true>; tag: string; name: string}` — ports `zNew`/`zDocs` (suffix → done + all docs; `num ≥ 1000` → lead; stage = highest matched step via `zKws`)
  - `type SyncAction =`
    `| {kind:'link'; projectId: string; item: ZItem; by: 'marker'|'path'|'moved'; changes: string[]}`
    `| {kind:'candidate'; projectId: string; item: ZItem}`
    `| {kind:'create'; item: ZItem}`
    `| {kind:'missing'; projectId: string}`
  - `planSync(projects: KnownProject[], payload: ZPayload, lastAt: string|null): {skip: true} | {skip: false; actions: SyncAction[]}` — throws `Error('empty payload')` when `!ok` or `items` empty

Matching order (each item used at most once; projects in order):
1. `item.vosProjectId === project.id` → `link by 'marker'`
2. `zN(item.path) === zN(project.nasPath)` → `link by 'path'`
3. same `zPar` and same `num`, **only if exactly one** such unused item → `link by 'moved'`
4. for each `pending` project, a still-unused item where `item.name` contains `project.contractNo` **or** `zKey(item.client + zBase(item.name)) === zKey(project.client + project.name)` → `candidate` (never auto-link; the item is then marked used so it is not also created)
5. remaining unused items → `create`
Items whose `num` starts with `999` are ignored entirely (excluded folders).
Linked projects (`folderLink==='linked'`) with no item → `missing`. `changes` lists `이름 변경` / `번호 a → b` / `상태 …` / `위치 이동` as in `zUpd`.

- [ ] **Step 1: Write failing tests:**
  - `marker wins over path` · `path match keeps link` · `renamed folder same parent+num links as moved with change '이름 변경'`
  - `suffix _정산완료(261103) → folderState.status 'done'` · `num 1004 → 'lead'` · subs `['01. 분할납품요구서','06. 출고요청서']` on proc → stage 2
  - `contract number match only proposes candidate` (action kind `candidate`, no `link`, no `create` for that item)
  - `999 folder is ignored` (no action for an item with num `9990`)
  - `unknown folder → create`
  - `same at twice → {skip:true}`; `older at → {skip:true}`
  - **Review Focus:** `missing folder keeps project` (action `missing`), `empty payload is rejected` (throws), `path normalization` (`Z:/02.영업본부/A/01. x/` equals `z:\02.영업본부\a\01. x` and NFD input), `ambiguous number does not link` (two items with num `03` under one parent → no `moved`)
- [ ] **Step 2:** `npm test -- folderSync` → FAIL.
- [ ] **Step 3:** Implement (pure, no I/O).
- [ ] **Step 4:** `npm test -- folderSync` → PASS.
- [ ] **Step 5:** Commit `feat(sales): folder sync matching (5 steps, idempotent)`.

---

### Task 5: Write permission

**Files:**
- Modify: `web/src/lib/permissions.ts`
- Create: `web/src/lib/permissions.test.ts`

**Interfaces:**
- Produces: `canWriteSales(user: Pick<User,'role'|'teamId'>): boolean` — true for `admin`, `teamId === 'sales'`, or a team whose `parentId === 'sales'`.

- [ ] **Step 1:** Tests: admin true · sales true · pr/tech-sales/sales-planning true · production false · teamId null + member false.
- [ ] **Step 2:** `npm test -- permissions` → FAIL. **Step 3:** implement with `getTeam`. **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat(sales): canWriteSales`.

---

### Task 6: Repository (only DB access)

**Files:**
- Create: `web/src/lib/pg.ts`, `web/src/lib/repo/projects.ts`, `web/src/lib/repo/projects.test.ts`
- Modify: `infra/.env.example` (`DATABASE_URL=`, `SYNC_TOKEN=` with one-line comments), `web/.env.local` instructions in `README.md` (key names only)

**Interfaces:**
- Consumes: Tasks 1, 3, 4
- Produces (`pg.ts`): `type Db = { query: Pool['query'] }`; `pool: Pool` (lazy, `DATABASE_URL`); file starts with `import "server-only"`.
- Produces (`repo/projects.ts`, every function takes `db: Db = pool` last):
  - `type Actor = {email: string; name: string}`
  - `type ProjectListItem = {id; name; client; type: ArtifactType; status: BoardStatus; stage: number; tag: string; dueDate: string|null; folderLink; nasPath: string|null; docsDone: number; docsTotal: number; updatedAt: string}`
  - `type ProjectDetail = ProjectListItem & {contractNo: string|null; contractDate: string|null; clientContact: {person?: string; phone?: string}|null; candidatePath: string|null; docs: Record<string,true>; events: {at: string; kind: string; actor: string|null; text: string}[]}`
  - `listProjects(db?): Promise<ProjectListItem[]>` (excludes `deleted_at`)
  - `getProject(id: string, db?): Promise<ProjectDetail|null>`
  - `type NewProject = {type: ArtifactType; lead: boolean; client: string; name: string; contractNo?: string; contractDate?: string; dueDate?: string; contractor?: string; clientContact?: {person?: string; phone?: string}}`
  - `createProject(input: NewProject, actor: Actor, db?): Promise<{ok: true; id: string} | {ok: false; error: 'duplicate_contract_no'}>` — `source='web'`, `folder_link='pending'`, `year` from `contractDate` else current year, `company_id` = `company.code='VISION'`
  - `addComment(projectId: string, text: string, actor: Actor, db?): Promise<void>` (`project_event.kind='comment'`, `payload {text}`)
  - `applyFolderSync(payload: ZPayload, db?): Promise<{skipped: boolean; linked: number; candidates: number; created: number; missing: number}>` — loads `KnownProject[]` + `sync_state('z')`, calls `planSync`, applies in one transaction, updates `sync_state`, events kinds `folder_linked` / `folder_changed` / `folder_candidate` / `folder_missing` / `created_from_folder`; actor = NULL (system); `audit_log.action='sync'`
  - `linkCandidate(projectId: string, actor: Actor, db?): Promise<void>` — `candidate_path → nas_path`, `folder_link='linked'`
  - internal: `ensureAppUser(actor, db): Promise<string /*uuid*/>`, `findOrCreateOrg(name, db): Promise<string>`, `audit(userId|null, action, table, id, detail, db)`
- Tests run only when `TEST_DATABASE_URL` is set (`describe.skipIf(!process.env.TEST_DATABASE_URL)`); each test opens a client, `BEGIN`, passes the client as `db`, `ROLLBACK` after — no deletes needed (`vos_app` cannot delete).

- [ ] **Step 1: Write failing tests:** create → list shows it with `folderLink 'pending'` · `createProject rejects duplicate contract_no` · comment appears in `getProject().events` · every write leaves an `audit_log` row with the actor's `app_user.id` · `ensureAppUser` twice → same id · sync with marker links and sets stage · same payload twice → `skipped: true` and no new events.
- [ ] **Step 2:** `TEST_DATABASE_URL=postgres://vos_app:…@localhost:5432/visionos npm test -- repo` → FAIL.
- [ ] **Step 3:** Implement with parameterized SQL only.
- [ ] **Step 4:** Same command → PASS. Without the variable → tests reported as skipped.
- [ ] **Step 5:** Commit `feat(sales): projects repository (TEMP D24)`.

---

### Task 7: Board, detail and comments

**Files:**
- Modify: `web/src/app/(main)/(dept)/sales/(division)/page.tsx` (replace mock), `web/src/lib/menu.ts`, `web/src/app/globals.css` (remove `.sales-*` rules no longer used)
- Create: `.../(division)/projects/[id]/page.tsx`, `.../(division)/actions.ts`, `.../(division)/_components/{KpiStrip,BoardFilters,ProjectRow,StageFlow,FolderActions,CommentForm}.tsx`

**Interfaces:**
- Consumes: `listProjects`, `getProject`, `addComment`, `linkCandidate` (Task 6), `canWriteSales` (Task 5), `TYPES/TABS/TAB_OF/stagesOf` (Task 1), `StageLamp`, `StatusBadge`, `DeptLabel`, `Card`, `PageHeader` (`components/ui.tsx`)
- Produces: `addCommentAction(projectId: string, _prev, form: FormData)` · `linkCandidateAction(projectId: string)` — both `requireUser` + `canWriteSales`, else `{error:'영업본부만 쓸 수 있습니다.'}`
- Board (server component; filters via `searchParams` `tab`, `st`, `q` inside `<Suspense>`):
  - KPI strip: 진행 중 사업 (영업 중 n · 완료 n) · 분류별 건수 · 평균 서류 준비율 (`docsDone/docsTotal` of run) · 입금 대기 (run at a stage named 세금계산서/대금청구)
  - tabs `TABS`, status `진행 · 영업 중 · 완료`, search over client+name; grouped by client; row = name · type chip · `StageLamp` (`stages = stagesOf(...).map(s=>s.n)`) · folder badge (`폴더 대기` / `연결 후보` / none)
  - Header action `새 사업 등록` → `/sales/projects/new`, shown only when `canWriteSales`
- Detail: stage flow with per-stage doc checks (checked = `docs["i-j"]`), events list, `CommentForm` (writers only), `FolderActions`:
  - path copy (setting `vos.drive`, default `Z:` in localStorage, replaces the leading `X:`)
  - `visionfolder:` link = `'visionfolder:' + encodeURI(path without drive)`
  - `Claude에서 폴더 만들기` (only `folderLink==='pending'`): copies spec §2.3 prompt with `{id, 유형 TYPES[type].n, 발주처, 사업명, 계약번호}` and shows a toast "프롬프트를 복사했습니다. Claude 데스크톱에 붙여 넣으세요."
  - `candidate` → shows `candidatePath` + `이 폴더로 연결` (writers only)
- `menu.ts` sales: `{key:"", label:"사업 현황판", built:true}` stays; replace `projects` placeholder with `{key:"projects/new", label:"새 사업 등록", icon:"doc", built:true}`

- [ ] **Step 1:** Build the board with an empty DB → "등록된 사업이 없습니다. 「새 사업 등록」이나 폴더 동기화로 시작하세요."
- [ ] **Step 2:** `npm run lint && npx tsc --noEmit` → clean.
- [ ] **Step 3:** With rows created in Task 6's way (fake), check in the browser as `test-sales-leader@vos.test`: filters, grouping, detail, add comment → visible after reload and as `test-production-member@vos.test` (read-only: no comment form, no 새 사업 등록).
- [ ] **Step 4:** Commit `feat(sales): board and project detail on real data`.

---

### Task 8: New project form + sync route

**Files:**
- Create: `.../(division)/projects/new/page.tsx`, `.../(division)/_components/NewProjectForm.tsx`, `web/src/app/api/sync/folders/route.ts`, `web/src/app/api/sync/folders/route.test.ts`
- Modify: `.../(division)/actions.ts` (+ `createProjectAction`)

**Interfaces:**
- Consumes: `pdfText`, `parseContract`, `isScanned` (Task 2), `createProject`, `applyFolderSync` (Task 6)
- Produces:
  - `createProjectAction(_prev, form: FormData): Promise<{error?: string}>` → on success `redirect('/sales/projects/' + id)`; duplicate → `{error:'이미 등록된 계약번호입니다.'}`
  - `POST /api/sync/folders`: `Authorization: Bearer ${SYNC_TOKEN}` compared with `timingSafeEqual`; missing env → 503; wrong token → 401; invalid JSON / `empty payload` → 400 `{error}`; success → 200 with `applyFolderSync` result
- Form: type selector (`TYPES`), `영업 중(계약 전)` checkbox, 발주처, 사업명, 계약번호, 계약일, 납기, 계약자, 실수요부서 담당자; PDF input fills fields; scanned → "글자를 읽을 수 없는 PDF입니다 (스캔 이미지일 수 있음). 직접 입력하세요." + `Claude에서 읽기` (copies "첨부한 분납서에서 납품요구번호·납품요구일자·사업명·수요기관·계약자·납품기한을 표로 뽑아 줘.")

- [ ] **Step 1: Write failing route tests** (call the exported `POST` with a `Request`; repo mocked with `vi.mock`): no token env → 503 · wrong token → 401 · `{ok:false}` → 400 · valid → 200 and `applyFolderSync` called once.
- [ ] **Step 2:** `npm test -- route` → FAIL. **Step 3:** implement route + form. **Step 4:** PASS.
- [ ] **Step 5:** Manual: upload a text PDF made from the Task 2 fake sample → fields filled → save → detail shows `폴더 대기`; copy prompt; send a fake sync with `vosProjectId` = that id (`curl -H "Authorization: Bearer $SYNC_TOKEN" -d @fake-sync.json`) → `연결됨` + stage; resend → no change.
- [ ] **Step 6:** Commit `feat(sales): new project from 분납서 and folder sync endpoint`.

---

### Task 9: Docs and final check

**Files:**
- Create: `docs/knowledge-base/topics/sales-board.md` (frontmatter like other notes: id `20261205-sales-board`, tags `[backend, infra]`)
- Modify: `docs/knowledge-base/INDEX.md` (registry line), `docs/knowledge-base/topics/infra/_topic.md` (link)

- [ ] **Step 1:** Note covers: data flow (form / sync → repo → DB), 5-step matching, `_vos.json` marker, `basic_info` keys, TEMP(D24) swap point, how to send a test sync, open items (NAS check for hidden file, `gen` mapping 확인 필요).
- [ ] **Step 2:** `npm run lint`, `npm test`, `npx next build` → all pass; `cd infra && docker compose up -d --build` → board loads at `https://localhost/sales`.
- [ ] **Step 3:** Walk the spec §6 checklist, mark each item with the test or manual step that proved it.
- [ ] **Step 4:** Commit `docs(sales): sales board note`.
