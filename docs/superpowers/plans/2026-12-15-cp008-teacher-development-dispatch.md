# CP-008 Teacher development dispatch implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Enable the owner-approved CP-008 Teacher development exception and provide a reproducible local launch guide for owner UI testing.

**Architecture:** Add an independent, default-off Teacher flag to the existing NestJS preflight. Teacher-only orchestration checks ACTIVE Teacher status without running Student-only guards; downstream Teacher services retain class authorization, input eligibility, output validation and context/report handling. Use the existing GPU Compose overlay with the pinned structured-evidence-v3 manifest.

**Tech Stack:** NestJS/TypeScript, Jest, Prisma/PostgreSQL, FastAPI/Ollama, Docker Compose, Windows PowerShell.

**Spec:** `docs/proposals/change-requests/CP-008-teacher-ai-development-dispatch-exception.md`; owner explicitly requested execution on 2026-12-15 and backend checks only, leaving UI testing to the owner.

## Global Constraints

- Frozen baseline and manifest hashes remain read-only. Preserve all unrelated workspace edits; execute in place because this work depends on the existing uncommitted Teacher implementation.
- Trace: UC-TEA-005/006/007/008, FR-TEA-004/005/006/007/008, BR-002/004/007/009/010/011/018/026/030/031/035/044/045, API-TEA-ANALYSIS-001/REPORT-001/HISTORY-001/002, SCR-TEA-005/006.
- `TEACHER_AI_DEV_ENABLED` defaults to `false`; only exact string `true`, `NODE_ENV=development`, database `dacn`, valid runtime configuration and task `TEACHER_CLASS_ANALYSIS` enable this exception. No expiration invented; owner can revoke via flag.
- Keep Student/Admin rules, public API, single attempt, 60-second timeout, validation, logging and save/history semantics. No fake capacity profile or invented token budget.
- Pin runtime to `model-manifest.teacher-structured-evidence-v3-candidate.json`; no change to model/digest/options or historical manifests.
- Perform backend verification only: narrow Jest regression suites, API lint/typecheck/build, Teacher PostgreSQL integration where available. Defer frontend/browser E2E, full-repo tests and model benchmarks/manual quality. No destructive seed/reset of development data.

## Review Focus

- Teacher flag must not unlock Student/Admin or production/other DBs.
- Teacher inference must work with Student Phase 1 enabled and with Student flags disabled.
- Non-Teacher/inactive users cannot use the Teacher path; blocked requests must not dispatch/log.
- Test real NestJS config-provider wiring as well as pure preflight; unset flag defaults off.
- Runtime may not exist locally; report actual readiness independently of offline backend checks and provide exact owner launch commands.

### Task 1: Approval and backend dispatch exception

**Files:** Modify `apps/api/src/ai/ai-capacity-preflight.ts`, `ai.service.ts`, `ai.module.ts`, `.env.example`, CP-008 proposal; create `docs/implementation/releases/CP-008/Project_Owner_Approval_Record_CP-008_2026-12-15.md`; update `apps/api/src/ai/ai-capacity-preflight.spec.ts`, `ai.service.spec.ts`; create `apps/api/src/ai/ai.module.spec.ts`.

**Interfaces:** Add optional `teacherDevFlag?: unknown` to preflight config; export `isTeacherDevelopmentEnabled(config: AiCapacityPreflightConfig): boolean`. Reuse `AiCapacityPreflightConfig` for `AiService` configuration to keep the module/service shape consistent.

- [x] Record the owner's actual CP-008 approval, limited to development dispatch/verification waiver; update the proposal status to APPROVED FOR DEVELOPMENT EXCEPTION and link the approval record. Keep capacity certification explicitly pending. Do not approve unrelated proposals.
- [x] Add regressions for Teacher flag string/default, environment, DB, runtime, Student/Admin isolation; successful active Teacher inference with all Student flags off and Phase 1 on; disabled/invalid users reject before gateway/log; existing Student behavior remains exercised. Add module provider wiring tests using `Test.createTestingModule`, overriding PrismaService and ConfigService dependencies as needed, and resolve AI_CAPACITY_CONFIG to assert exact/default flag.
- [x] Run new tests RED with `pnpm --filter @dacn/api exec jest --runInBand src/ai/ai-capacity-preflight.spec.ts src/ai/ai.service.spec.ts src/ai/ai.module.spec.ts`.
- [x] Implement the helper and task-specific branch in preflight. In `AiService.infer`, after preflight, handle Teacher task independently: require ACTIVE TEACHER; otherwise keep existing Student checks exactly. Continue into the existing one `runAttempt` dispatch. Wire `TEACHER_AI_DEV_ENABLED` from ConfigService defaulting to false; add default-off example entry.
- [x] Run the same tests GREEN plus Teacher service/evidence/report/history and output validator/request-log suites. Fix only CP-008 regressions.

### Task 2: Launch configuration, runbook and backend verification

**Files:** Create `docs/implementation/ai-runtime/Teacher_AI_Development_CP008_Runbook.md`; update `docs/implementation/Teacher_Structured_Evidence_Profile_Review.md` with the scoped exception and preserve pending certification. Local ignored `.env` may be updated to enable the approved flag and select the v3 manifest after verifying existing development DB/environment; preserve all other entries and existing token, generate a private token only if empty. No secrets in tracked files or output.

**Interfaces:** Reuse `docker compose --env-file .env -f ai/compose.yaml -f ai/compose.gpu.yaml` and environment `AI_RUNTIME_MODEL_MANIFEST=model-manifest.teacher-structured-evidence-v3-candidate.json`; inference endpoint/base URL remains unchanged. Model must be present in the existing Compose volume or retrieved using its pinned tag, with full digest verification through runtime readiness.

- [x] Write PowerShell commands from repository root: set private env entries, start Ollama with GPU, pull model when missing, build/start runtime, verify `/health/ready`, restart NestJS/Web, rollback via flag. Include expected HTTP/result shapes, sufficient data requirement, save/history steps and troubleshooting codes without printing tokens. Avoid suggesting a reseed.
- [x] Inspect local Docker/GPU/model availability and safely configure local `.env` if the expected development settings are present. Start the existing AI services if feasible; report any download/permission/hardware blocker explicitly and provide commands the owner can run. No inference benchmark or browser automation.
- [x] Run `pnpm --filter @dacn/api lint`, `typecheck`, `build`, targeted Jest. Before ANY mutating integration command or migration, parse effective TEST_DATABASE_URL and development DATABASE_URL using dotenv and URL parsing without printing credentials; abort unless the test database name is exactly `dacn_test` and its identity differs from development `dacn`. The repository guard alone does not enforce this name. Then use the repository test-database guard/migration setup and run only Teacher integration. These existing tests mock `AiService.infer`, so report them as PostgreSQL/API/data coverage, not live dispatch evidence; new service/config tests cover the exception's dispatch path.

  Targeted integration execution: from `apps/api`, use `pnpm exec tsx -e` to import `requireTestDatabaseUrl` from `./prisma/test-database-url` and `spawnSync` from `node:child_process`. Call the guard, verify decoded `new URL(testUrl).pathname` equals `/dacn_test`, and verify the loaded development URL names `/dacn`. Only after these checks build child env `{ ...process.env, DEVELOPMENT_DATABASE_URL: process.env.DATABASE_URL, DATABASE_URL: testUrl }`. Sequentially run `spawnSync('pnpm', ['exec','prisma','migrate','deploy'], { env, stdio:'inherit', shell:true })` then `spawnSync('pnpm', ['exec','jest','--runInBand','--config','jest.integration.config.ts','test/teacher.integration-spec.ts'], { env, stdio:'inherit', shell:true })`, stopping on any nonzero exit. Do not use `test:integration`, whose wrapper runs all integration suites. This pins both migration and targeted Jest to the guarded test DB without exposing its URL.
- [x] Verify baseline hashes read-only (native command where available, otherwise LF-normalized hashing in memory). Have a fresh reviewer check the scoped diff; address findings and rerun affected checks.
- [x] Record actual results and remaining UI/live-model verification in the runbook; mark this plan's checkboxes based on evidence. Give the owner launch commands and expected results; do not claim UI or capacity PASS.

## Plan Review Gate

Approved — fresh read-only reviewer `gpt-6-sol`, medium, on 2026-12-15 after revisions specifying exact test DB checks and targeted migration/Jest execution. The current plan is approved for execution.

## Execution results — 2026-12-15

Native execution on existing feature/My/teacher-ai-analysis branch, preserving unrelated workspace work. RED: 6 expected failures, 48 passes. GREEN: 144/144 focused backend tests, 19/19 offline benchmark tests; final flag/service/module rerun 54/54. Teacher integration 25/25 on guarded dacn_test. API lint/typecheck/build passed. Baseline LF-normalized hashes 12/12. Runtime ready 200 with pinned v3 metadata; live Teacher POST returned 200 in 17,278 ms and 3 recommendations; no report saved. Frontend/E2E/full-repo/model benchmark/manual quality deferred as approved.

Execution notes: PowerShell multiline tsx -e produced no test output, so a temporary file ran the same guarded integration sequence and was removed after evidence collection. Build entrypoint is dist/src/main.js; NestJS is running on port 3101. Two preexisting unused benchmark arguments were removed to pass API lint; 19 offline tests cover that code. Independent reviewer found no backend blocker; the runbook token-output finding was corrected to write privately into .env. No capacity certification was issued, baseline files remain untouched, and no commit was created over the mixed workspace.
