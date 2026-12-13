# Student AI Functional Development Phase 1 Completion Plan

> **For agentic workers:** Complete and verify the existing uncommitted Phase 1 implementation in this checkout. The Project Owner explicitly prohibited commit and push.

**Goal:** Safely finish the owner-approved Student AI development mode for `NODE_ENV=development` + database `dacn`, default OFF and expiring exclusively at 2027-02-01 00:00 Asia/Ho_Chi_Minh, without weakening CP-002 or existing Student protections.

**Architecture:** Reuse the existing AI preflight, Student services, `TemporaryContext`, and PostgreSQL transactions. Phase 1 bypasses only the CP-002 synthetic identity/data filters for the three existing Student AI tasks; authentication, active status, ownership, API/output/semantic validation, timeout, Preview → Apply, Apply-time revalidation, atomic transactions, replay protection, and persistence stay in the existing layers.

**Tech Stack:** pnpm, NestJS, TypeScript, Prisma, PostgreSQL, Jest, Next.js, Vitest, Playwright.

**Specs:** `docs/proposals/change-requests/CR-Student-AI-Functional-Dacn-Development-Phase1-DRAFT.md` and `docs/proposals/change-requests/CR-Student-AI-Minute-Rounding-DRAFT.md` (both approved by the Project Owner; R3 baseline and approved CP-002 documents remain governing constraints).

## Global Constraints

- Only exact `NODE_ENV=development`, `DATABASE_URL` database name `dacn`, `STUDENT_AI_PHASE1_ENABLED=true`, valid runtime configuration, and one of the three Student AI task keys may use Phase 1.
- Phase 1 is disabled by default and expires exclusively at `2027-02-01T00:00:00+07:00`; production stays fail-closed.
- Keep CP-002 behavior and its synthetic-data protections intact.
- Preserve authentication, active Student status, ownership, request/output/semantic validation, 60-second timeout, Preview → Apply confirmation, Apply-time revalidation, transaction, and replay protection.
- Only when the Phase 1 preflight is active on development `dacn`, interpret the input's shortest decimal representation as decimal hours and round `hours × 60` to the nearest whole minute, with exact half-minute values rounded upward. Accept only rounded values in `[1, 2,147,483,647]`; reject out-of-range values before inference or writes. Use the same canonical integer in validation, Generation, Preview, Apply, and readback. Phase 1 off, CP-002, and all other environments preserve existing baseline conversion behavior.
- Do not send production or otherwise unauthorized data to the runtime. The Project Owner confirmed that `dacn` data and private NestJS/runtime configuration are within the approved scope; still verify effective local settings without printing secrets before activation.
- Before integration tests, verify `TEST_DATABASE_URL` identifies the dedicated `dacn_test` database and differs from `DATABASE_URL`; the integration runner deliberately passes the verified test URL to its migration/Jest child processes even when the parent `.env` points at `dacn`.
- Do not reset or reseed any non-test database. E2E setup may seed only the verified `dacn_test` database.
- Do not change frozen baseline files, model, prompt, runtime, manual CRUD, database schema, or public response shape; do not commit or push.

---

### Task 1: Audit the existing fail-closed mode and Phase 1 unit coverage

**Files:**
- Review: `apps/api/src/ai/ai-capacity-preflight.ts`
- Review: `apps/api/src/ai/ai.module.ts`
- Review: `apps/api/src/ai/ai.service.ts`
- Review: `apps/api/src/ai/ai.gateway.ts`
- Test: `apps/api/src/ai/ai-capacity-preflight.spec.ts`
- Test: `apps/api/src/ai/ai.config.spec.ts`
- Test: `apps/api/src/ai/ai.service.spec.ts`
- Test: `apps/api/src/ai/ai.gateway.spec.ts`

**Interfaces:**
- `isDacnPhase1Enabled(config)` accepts only the exact Phase 1 flag, development environment, `dacn`, configured runtime, and pre-expiry time.
- `assertAiCapacityProfileAvailable(task, config)` still permits only the three existing Student task keys for Phase 1 and keeps the separate CP-002 demo gate.
- `AiService.infer(user, feature, input)` requires an ACTIVE Student in Phase 1 and does not run synthetic fixture checks for that approved mode.
- Runtime HTTP 504 becomes the existing `AI_TIMEOUT` error with a single request attempt.

- [x] **Step 1: Review the existing dirty diff before editing.** Those source and unit-test changes were already present at task start; do not overwrite them or claim their original red-green history. Confirm the tests explicitly cover: disabled/missing flag, wrong env/database/runtime/task, expiry at the exclusive cutoff, arbitrary Student identity, inactive Student rejection, legacy CP-002 allow/deny cases, and 504 without retry.
- [x] **Step 2: Run the focused unit tests** with `pnpm --filter @dacn/api exec jest --runInBand src/ai/ai-capacity-preflight.spec.ts src/ai/ai.config.spec.ts src/ai/ai.service.spec.ts src/ai/ai.gateway.spec.ts`.
- [x] **Step 3: If a production guard is missing or a test fails, add a focused failing test before changing source.** For unrestricted generation dispatch, use this input and assertion in `ai.service.spec.ts`:

```ts
const input = { goal: 'Mục tiêu cá nhân ngoài fixture', availableMinutesPerWeek: 375,
  targetDeadline: '2027-01-30T12:00:00.000Z', assessments: [{ topicId: 'non-seed-topic' }], topics: [{ topicId: 'non-seed-topic' }] };
await service.infer({ ...student, id: 'different-student', email: 'different@example.test' },
  'STUDENT_STUDY_PLAN_GENERATION', input);
expect(gateway.infer).toHaveBeenCalledWith('STUDENT_STUDY_PLAN_GENERATION', expect.any(String), input);
```

Run the focused test and record the failure before making the smallest fix. The feature implementation and most tests were already in the dirty working tree at task start, so do not claim their original red-green history.
- [x] **Step 4: Rerun the focused unit tests** and confirm the Phase 1 guards and CP-002 regression cases pass together.

### Task 2: Audit Student Preview/Apply, ownership, persistence, and no-op behavior

**Files:**
- Review: `apps/api/src/student/study-plan-generation.service.ts`
- Review: `apps/api/src/student/study-plan-apply.service.ts`
- Review: `apps/api/src/student/study-plan-adjustment.service.ts`
- Review/test: `apps/api/src/student/study-context.service.ts` and `apps/api/src/student/study-context.service.spec.ts`
- Test: `apps/api/src/student/study-context.controller.spec.ts`
- Review: `apps/api/src/student/study-context.controller.ts`
- Test: `apps/api/src/student/study-plan-generation.service.spec.ts`
- Test: `apps/api/src/student/study-plan-apply.service.spec.ts`
- Test: `apps/api/src/student/study-plan-adjustment.service.spec.ts`
- Review/test: `apps/web/app/sinh-vien/muc-tieu-hoc-tap/study-context-form.tsx` and `study-context.test.tsx`
- Review/test: `apps/web/app/auth/api.ts`
- Review: `apps/web/app/sinh-vien/ke-hoach-hoc-tap/dieu-chinh/study-plan-adjustment.tsx`
- Test: `apps/web/app/sinh-vien/ke-hoach-hoc-tap/dieu-chinh/study-plan-adjustment.test.tsx`

**Interfaces:**
- Phase 1 preview context markers cannot be applied unless the exact development `dacn` Phase 1 preflight is active, regardless of the database/environment handling the context; enforce this before replay or business mutation. CP-002 markers retain the existing restricted path.
- Phase 1 accepts valid custom goals, hours that normalize to 1–2,147,483,647 whole minutes, future deadlines, and non-fixture plan/task IDs while the API and semantic validators remain authoritative.
- Only Phase 1 mode normalizes using decimal-safe nearest-minute half-up rounding; Phase 1 off, CP-002, and production retain baseline `hours × 60` behavior.
- Phase 1 zero-minute and above-Int-range results fail with the existing validation error before inference or writes. The web form maps only the server's existing validation details to the specific range message; it does not receive or expose the Phase 1 flag.
- Apply remains Student-owned, revalidates preview/resource state, and consumes/replays atomically.
- Phase 1 Apply rejects an already-issued OPEN Phase 1 preview whose minutes are not a valid integer in the approved range before archiving any current plan; valid consumed-reference replay remains unchanged. Non-Phase-1 behavior is preserved.
- In Phase 1, a no-op adjustment uses the existing response shape (`preview.changes: []`) and the UI presents a non-actionable unchanged state; CP-002 retains its previous no-op preview behavior.

- [x] **Step 1: Add failing tests before source changes** for Phase 1 decimal-safe rounding: `1.3333` → `80`; `1.025` → `62`; `1.024999` → `61`; `1.025001` → `62`; `0.008333333333333333` → `0` then reject; `0.008333333333333335` → `1`; `0.024999` → `1`; `0.025` → `2`; `0.025001` → `2`; zero-minute rejection; maximum accepted integer and the value above it. Remove any existing `1 / 120` hours → 1 minute expectation because no finite JSON decimal represents exactly one-half minute under the approved shortest-decimal rule. Add a Generation assertion that invalid Phase 1 values trigger no assessment/topic lookup, inference, or TemporaryContext creation, and a non-Phase-1 characterization preserving the current fractional `hours × 60` value.
- [x] **Step 2: Add controller tests** proving the same fractional request remains unrounded when Phase 1 is off and uses decimal-safe rounding plus the existing `400 VALIDATION_ERROR` response when Phase 1 is on.
- [x] **Step 3: Add Apply tests** for an OPEN fractional legacy Phase 1 preview, asserting rejection before current-plan archive/create/context consumption; a consumed preview replay, asserting the recorded result is returned unchanged; and a Phase 1-marked preview on non-`dacn`/production configuration, asserting rejection before replay or business mutation. Confirm CP-002 non-Phase-1 previews keep existing behavior.
- [x] **Step 4: Implement decimal-safe rounding and range validation in `StudyContextService` only when its caller supplies the server-side Phase 1 preflight state.** Pass that state from the context controller and Generation service; preserve baseline behavior in all other modes. Reject any Phase 1-marked Apply context unless the exact server-side Phase 1 preflight is active, in every environment/database, before replay or mutation. Keep consumed replay unchanged for an active Phase 1 context.
- [x] **Step 5: Run focused backend tests** with `pnpm --filter @dacn/api exec jest --runInBand src/student/study-context.service.spec.ts src/student/study-context.controller.spec.ts src/student/study-plan-generation.service.spec.ts src/student/study-plan-apply.service.spec.ts src/student/study-plan-adjustment.service.spec.ts`; confirm rounding boundaries, non-Phase-1 characterization, ownership/replay, and CP-002 behavior.
- [x] **Step 6: Preserve the form's positive-hours client validation** and map only the server's specific Phase 1 `VALIDATION_ERROR` detail to an inline supported-range message. Extend `ApiError` to retain error details without exposing Phase 1 configuration. Add UI tests for under-minimum and over-maximum server errors; run focused form test and web lint.
- [x] **Step 7: Review the Adjustment UI change against the approved Wireframe and `ui-ux-pro-max` findings.** Preserve the established style; ensure Phase 1 empty changes have readable text, no Apply action, and no color-only state; retain CP-002's existing no-op behavior.
- [x] **Step 8: Rerun focused backend/frontend tests after corrections and confirm CP-002 and non-Phase-1 behavior are unchanged.**

### Task 3: Verify multiple Students and fixture-limit removal on isolated PostgreSQL

**Files:**
- Test: `apps/api/test/student-ai-phase1.integration-spec.ts`
- Runner: `apps/api/scripts/run-integration-tests.ts`
- Guard: `apps/api/prisma/test-database-url.ts`
- Existing auth coverage: `apps/api/test/auth.integration-spec.ts`, `apps/api/test/student-tasks.integration-spec.ts`

**Interfaces:**
- `requireTestDatabaseUrl()` rejects a test URL identical to `DATABASE_URL`; the release procedure adds a stricter pre-run check that the actual database name is `dacn_test`.
- Integration uses random UUID Student identities and stubbed inference at `AiService`; it proves PostgreSQL persistence/ownership, while the existing API integration tests cover ACTIVE status, non-Student/disabled access, token checks, and protected routes.

- [x] **Step 1: Before any migration or test write, run this local, secret-safe preflight** from the repo root. It prints only the test database name and pass/fail, never either URL:

```bash
rtk pnpm --filter @dacn/api exec node -e 'const dotenv=require("dotenv");dotenv.config({path:"../../.env"});dotenv.config({path:"../../.env.example"});const dev=process.env.DATABASE_URL,test=process.env.TEST_DATABASE_URL;const u=v=>new URL(v);const id=v=>{const x=u(v);return `${x.hostname}:${x.port||"5432"}${x.pathname}${x.searchParams.get("schema")||""}`};if(!test||u(test).pathname!=="/dacn_test"||!dev||id(test)===id(dev)){process.stderr.write("BLOCKED: TEST_DATABASE_URL must identify distinct dacn_test\n");process.exit(1)}process.stdout.write(JSON.stringify({testDatabase:"dacn_test",distinctFromDevelopment:true})+"\n")'
```

If any condition fails, stop DB tests and report `BLOCKED`.
- [x] **Step 2: Strengthen the existing multi-Student case** to use custom goals, a future deadline outside the CP-002 fixed date, and hours above the fixture ceiling. Use `6.333` hours for one Student and `7.25` for the other; assert `380` and `435` minutes in AI input, Preview, Apply persistence, and readback. The test must also show each Student cannot apply the other Student's generation or adjustment reference.
- [x] **Step 3: Run `pnpm test:integration`** only after Step 1 passes. `apps/api/scripts/run-integration-tests.ts` deliberately keeps the parent's `DATABASE_URL` as `DEVELOPMENT_DATABASE_URL`, then overrides the child `DATABASE_URL` with the verified `TEST_DATABASE_URL` for `prisma migrate deploy` and Jest.
- [x] **Step 4: Confirm the PostgreSQL test result** for both Students: learning analysis uses each Student's own assessment/custom goal; rounded fractional-hour minutes reach Preview, Apply, and reload unchanged; generation preview applies only for its owner; saved plan/task reloads; adjustment changes persist; applying an empty/no-op proposal leaves task fields unchanged; generated rows are cleaned up by their random IDs.
- [x] **Step 5: Rerun integration tests** after any correction. Never reset or reseed `dacn`.

### Task 4: Verify E2E safety, timeout mapping, and operator documentation

**Files:**
- Review: `apps/api/src/ai/ai.gateway.ts`
- Test: `apps/api/src/ai/ai.gateway.spec.ts`
- E2E setup: `apps/api/scripts/prepare-e2e.ts`
- E2E config/specs: `apps/web/playwright.config.ts`, `apps/web/e2e/`
- Review: `docs/proposals/change-requests/CR-Student-AI-Functional-Dacn-Development-Phase1-DRAFT.md`
- Review: `docs/implementation/ai-runtime/Student_AI_MVP_Demo_Runbook.md`
- Review: `.env.example`

**Interfaces:**
- The Playwright prepare script migrates and seeds only `TEST_DATABASE_URL`; run it only after the `dacn_test` preflight passes.
- API E2E runs with `STUDENT_AI_PHASE1_ENABLED=false` and mocked AI routes so it does not dispatch to the private runtime.
- `.env.example` keeps `STUDENT_AI_PHASE1_ENABLED=false`; the CR/runbook capture approval, scope, expiry, opt-in, kill switch, and 504 cold-start limitation without editing frozen baseline.

- [x] **Step 1: Confirm the HTTP 504 unit test** asserts `AI_TIMEOUT` and exactly one `fetch` call; rerun `pnpm --filter @dacn/api exec jest --runInBand src/ai/ai.gateway.spec.ts`.
- [x] **Step 2: Inspect the E2E specs** to confirm Student AI calls are mocked and no suite expects to exercise the live VM/model. Run `rtk env STUDENT_AI_PHASE1_ENABLED=false pnpm test:e2e` after the same `dacn_test` identity preflight. If seed preflight fails, inspect exact row/reference diagnostics and repair only test fixture/setup code or safe test-database data; never reset any database. If unresolved, keep Browser QA `BLOCKED` and report the specific fixture defect.
- [x] **Step 3: Review the CR, runbook, and `.env.example`** for the exact approved expiration and activation/toggle instructions. Do not alter R3 baseline or manifest files.
- [x] **Step 4: Rerun affected API/UI tests** and verify no model, prompt, runtime, schema, or public API changes were introduced.

### Task 5: Run release gates, verify configuration, then enable the local development mode

**Files:**
- Read only: implementation/test/document diffs and `docs/baseline/BASELINE_MANIFEST.sha256`
- Private configuration, only after all preceding tests pass: root `.env` or equivalent private NestJS environment

- [x] **Step 1: Run release checks** in this order: `pnpm verify:baseline`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm test:integration`, `pnpm test:e2e`, `pnpm build`. Record each actual result; run the database commands only after the `dacn_test` check passes.
- [x] **Step 2: After all code gates pass, run this secret-safe configuration preflight** from the repo root (the command executes in `apps/api`, matching Nest's dotenv paths). It asserts `NODE_ENV=development`, database name `dacn`, configured AI URL/token, the flag `false`, and aligned local web/API/CORS origins; it prints only booleans and database name. Check whether the `.env` JWT secret is valid without printing it; an invalid `.env` JWT is handled by the process-only override in Step 3, while any failed environment/runtime/origin check blocks activation.

```bash
rtk pnpm --filter @dacn/api exec node -e 'const dotenv=require("dotenv");dotenv.config({path:"../../.env"});dotenv.config({path:"../../.env.example"});const e=process.env;let db=null,api=null;try{db=new URL(e.DATABASE_URL).pathname.slice(1)}catch{}try{const u=new URL(e.NEXT_PUBLIC_API_BASE_URL||"http://localhost:3101/api/v1");api=u.origin==="http://localhost:3101"&&u.pathname==="/api/v1"}catch{}const origin=e.FRONTEND_ORIGIN||"http://localhost:3100";const ok={nodeEnv:e.NODE_ENV==="development",database:db==="dacn",runtimeUrl:!!e.AI_RUNTIME_BASE_URL,runtimeToken:!!e.AI_RUNTIME_TOKEN,phase1Off:e.STUDENT_AI_PHASE1_ENABLED==="false",webApiBase:api,frontendOrigin:origin==="http://localhost:3100"};process.stdout.write(JSON.stringify({checks:ok,databaseName:db})+"\n");if(Object.values(ok).some(v=>!v))process.exit(1)'
```

The owner-confirmed data scope is already recorded in this conversation. Check JWT validity without printing or modifying the value:

```bash
rtk pnpm --filter @dacn/api exec tsx -e 'import dotenv from "dotenv";import {validateJwtAccessSecret} from "./src/auth/auth.config";dotenv.config({path:"../../.env"});dotenv.config({path:"../../.env.example"});let valid=false;try{validateJwtAccessSecret(process.env.JWT_ACCESS_SECRET);valid=true}catch{}process.stdout.write(JSON.stringify({jwtSecretValid:valid})+"\n")'
```

Then verify the exact AI config through the production parser without printing its URL or token:

```bash
rtk pnpm --filter @dacn/api exec tsx -e 'import dotenv from "dotenv";import {loadAiConfig} from "./src/ai/ai.config";dotenv.config({path:"../../.env"});dotenv.config({path:"../../.env.example"});const config=loadAiConfig(process.env);process.stdout.write(JSON.stringify({aiRuntimeConfigValid:config.available})+"\n");if(!config.available)process.exit(1)'
```

If any required environment/runtime/origin check or AI parser check fails, keep the flag false and report `BLOCKED`. `jwtSecretValid: false` is not itself a blocker because Step 3 supplies a process-only valid secret without modifying `.env`.
- [x] **Step 3: Only after Step 2 passes, update exactly the existing Phase 1 line in root `.env` and verify it without printing other settings:**

```bash
rtk node -e 'const fs=require("node:fs");const p=".env";const s=fs.readFileSync(p,"utf8");const lines=s.split(/\r?\n/);const at=lines.map((x,i)=>/^\s*STUDENT_AI_PHASE1_ENABLED\s*=/.test(x)?i:-1).filter(i=>i>=0);if(at.length!==1)throw new Error("Expected exactly one Phase 1 setting");lines[at[0]]="STUDENT_AI_PHASE1_ENABLED=true";fs.writeFileSync(p,lines.join("\n"));const v=fs.readFileSync(p,"utf8").split(/\r?\n/).filter(x=>/^\s*STUDENT_AI_PHASE1_ENABLED\s*=/.test(x));if(v.length!==1||!/^\s*STUDENT_AI_PHASE1_ENABLED\s*=\s*true\s*$/.test(v[0]))throw new Error("Phase 1 flag readback failed");process.stdout.write("Phase 1 flag=true\n")'
node -e 'const {spawn}=require("node:child_process");const {randomBytes}=require("node:crypto");const child=spawn("pnpm",["--filter","@dacn/api","dev"],{stdio:"inherit",env:{...process.env,JWT_ACCESS_SECRET:randomBytes(32).toString("base64")}});child.on("exit",code=>process.exit(code??1))'
```

`apps/api/src/app.module.ts` loads root `.env` with `ConfigModule.forRoot({ envFilePath: ['../../.env', '.env'] })`; the process-only JWT environment override takes precedence for this local QA session and is never printed or written to disk. Start the API if none is running; if a task-owned API process is already running, stop it with its terminal Ctrl-C and restart. Do not kill an unidentified process. If startup/health verification fails, stop only the process started for this task, restore the flag to `false` with the same exact-line procedure, verify readback, and report `BLOCKED`.
- [x] **Step 4: Verify the local API process responds with `rtk curl --fail --silent http://localhost:3101/api/v1/health`, rerun the safe configuration preflight with only `phase1Off` changed to `phase1On: e.STUDENT_AI_PHASE1_ENABLED === "true"`, and verify `rtk rg -n '^STUDENT_AI_PHASE1_ENABLED=' .env` prints exactly one true setting. Do not call the AI runtime or mutate `dacn` during this step. If another process already owns the port, do not terminate an unidentified process; report `BLOCKED` and its port conflict.**
- [x] **Step 5: Start the Browser QA web app** with `pnpm --filter @dacn/web dev` (it binds port 3100 and uses the previously verified `NEXT_PUBLIC_API_BASE_URL`); leave both dev servers available for QA. Verify the login page responds with `rtk curl --fail --silent --output /dev/null --write-out '%{http_code}\n' http://localhost:3100/dang-nhap`. The `/` route redirects unauthenticated users to login; HTTP 307 there is expected. Do not perform a Student AI request or mutate `dacn` here.
- [x] **Step 6: Report Browser QA `READY` only if AI config validation passes, the safe active-config readback shows development/`dacn`/flag true, Nest health returns OK, and Next.js returns HTTP 200. This means the app is ready for Browser QA; it does not claim a real inference was rechecked. Otherwise report `BLOCKED` with the unmet condition. Do not reset, reseed, commit, or push.**
