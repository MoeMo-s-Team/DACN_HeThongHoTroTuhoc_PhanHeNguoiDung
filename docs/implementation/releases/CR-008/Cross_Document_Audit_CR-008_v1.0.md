# Cross-Document Audit — CR-008 v1.0

**Date:** 2026-12-13  
**Result:** PASS WITH KNOWN OUT-OF-SCOPE TEACHER INTEGRATION FAILURES  
**Baseline:** `DACN-REQ-UC-BL-2026-10-26-R3` remains unchanged.

## Audit checks

| Check | Result |
|---|---|
| Approval and authority | PASS — user-approved CP-008 was released as CR-008 v1.0; downstream register identifies it once. |
| Baseline protection | PASS — no file under `docs/baseline/` changed; `pnpm verify:baseline` passed. |
| Mastery formula | PASS — Decimal calculation uses latest AssessmentResult and the mean of latest attempts per distinct Lesson; 30/70, single-source fallback, null for no data, stable ID tie-break. Existing histories are queried directly; no projection/backfill/schema migration. |
| Consistency and history | PASS — QuizAttempt insert and mastery calculation share a transaction; same-Student Quiz submissions lock the Student row; post-submit integration checks retry replacement, concurrent requests and a new AssessmentResult. AssessmentResult/QuizAttempt rows remain append-only. |
| Shared mastery callers | PASS — dashboard/results feed the existing Learning Analysis and Plan Generation services; Adjustment now receives the same calculated score for Topics in TODO tasks. Existing classification thresholds are unchanged. |
| Lesson/task rules | PASS — catalog queries published Lessons independently of StudyPlans; plan and adjustment Apply choose only relevant published same-Topic Lesson or null; shared Lesson Detail remains the task link target. |
| AI contract | PASS — Release 1 files unchanged; Release 2 Adjustment input overlay has verified checksums. Python contract suite passes. Live AI inference/capacity was not tested or certified. |
| Seed safety and breadth | PASS — second idempotent seed run retained identities/history. Development database after the live demo has 1 Course, 9 Topics, 11 Lessons, 11 Quizzes, 55 Questions, 2 QuizAttempts (one pre-existing plus one live demo Attempt); all 9 Topics have Lessons. No migration. |
| Student tests | PASS — API unit 30 suites/289 tests; Web unit 22 files/119 tests; Student PostgreSQL integration 77 tests passed, including legacy Attempt, ownership, retry, new assessment and concurrent submissions. Live browser demo passed. |
| Repository gates | PASS — API/Web typecheck, repository lint, API/Web build, `pnpm contracts:check`, Python pytest (42), Release 2 checksums and baseline verification passed. |
| Existing Teacher integration | KNOWN FAILURE — three Teacher integration assertions fail (`SCR-TEA-002`, `SCR-TEA-003`, `SCR-TEA-004`) because expected response fields are missing. These match the previously reported CR-007 failures; Teacher code/tests were not changed. |

## Evidence and limits

- The live Playwright demo logged in against the development API, opened the Lesson catalog and detail, obtained a real Quiz from the API, submitted answers to the real backend, rendered and reloaded the persisted result, then opened a linked task Lesson. Quiz submission was performed through browser `fetch` because automated radio selection stalled in the local browser harness; therefore the visual option-selection controls were not independently verified in that browser run.
- Plan Apply/Adjustment were covered by unit tests and contract/payload checks. A live AI-generated plan and AI runtime inference were not demonstrated; the local model capacity manifest remains uncertified.
- No Teacher integration code was modified. The integration suite is not fully green due to the three out-of-scope failures above.

## UAT defect follow-up — 2026-12-14

**Scope:** corrective work remains within approved CR-008. Baseline R3, database schema, Lesson/Quiz history, existing plans, and Teacher/Admin code were not changed.

| UAT item | Finding and outcome |
|---|---|
| BUG-001 Topic mapping | **FIXED in code; API regression tests PASS.** Generation previously sent valid Topic IDs/names and validated only ID membership, then projected the AI-selected ID directly into Preview. Lesson matching occurs later and is correctly restricted to the chosen Topic, so it was not the source. Generation now infers a unique Topic from task title/goal and published Lesson evidence; a conflict is corrected before Preview. Ambiguous or unsupported tasks fail closed, and no preview context is created. No existing StudyTask was rewritten. |
| BUG-002 Analysis | **FIXED; live authenticated Student API smoke PASS after runtime/schema alignment.** The Analysis service supplies effective Topic mastery and backend-owned classifications. NestJS continues rejecting non-Vietnamese, topic-name, numeric, or mastery-classification claims. See the 2026-12-14 resolution note below for the runtime deployment drift and constrained generation schema that restored valid output without changing the model or validator. |
| BUG-003 HTTP 504 | **PARTIAL; transient timeout confirmed, cause narrowed to the configured inference deadline.** Read-only `AIRequestLog` evidence records generation `AI_TIMEOUT` at 60,006 ms, followed by success at 57,242 ms. API gateway and FastAPI/Ollama attempt limits are both fixed at 60 seconds; no retry or timeout increase was added. Logs do not distinguish API abort from runtime/Ollama timeout or prove whether cold start caused the overrun. Failed inference precedes TemporaryContext creation, and a regression test verifies no Preview is persisted on timeout. |
| 30/70 mastery | **VERIFIED by regression test.** Assessment 40 with latest-per-Lesson Quiz average 100 yields 82. Live Student A data has separate Topic records `Database` (Assessment 79.99) and `Databases` (two latest Lesson scores 60/60, Quiz average/mastery 60, coverage 2/3); it therefore does not currently provide a mixed-source live example. Student B currently has no AssessmentResult or StudyPlan and one Git Quiz Attempt at 100. |
| Plan Adjustment Apply | **PARTIAL / not demonstrated live.** Existing unit coverage confirms effective mastery payload and adjustment behavior. UAT's live model returned “no adjustment needed,” so no real Preview→Apply was available; no model response was altered or fabricated. |

The earlier v1 runtime smoke calls returned Chinese in 22.3 s and 8.1 s; these remain historical evidence of the failure and were not authenticated Student API demos.

### BUG-002 Resolution — 2026-12-14

Investigation found the VM had an older AI task registry than the current repository. Its free-form generation schema allowed any non-empty language, while NestJS correctly required safe Vietnamese commentary. The stale runtime and current API shared the same v1 prompt identifier, so readiness could not detect that deployment drift. After deploying the current prompt, the 1.5B model still chose Chinese for free-form `reasons`, confirming the model's unconstrained language output as the immediate failure.

The internal Learning Analysis generation schema now constrains `reasons` to distinct, reviewed Vietnamese strings. An Ollama 1.5B live probe with this exact schema returned valid Vietnamese JSON. Prompt metadata advanced to `stu-learning-analysis-v3` across NestJS, FastAPI, and both manifests. NestJS now rejects success envelopes reporting a stale prompt version. The VM runtime was rebuilt from these repository files while retaining `qwen2.5:1.5b`; no public API schema, model, mastery calculation, semantic validator, database schema, or business data changed.

After deployment, Student A authenticated and `POST /api/v1/student/ai/learning-analysis` returned HTTP 200. The response passed backend validation and retained backend-provided Topic classifications. AI Runtime readiness was `ready`, and `ollama ps` confirmed the 1.5B model was active. This is one live functional smoke, not a capacity certification. No database reset, migration, or new dependency was used.

**Verification:** In the 2026-12-14 resolution, API unit tests passed (31 suites / 298 tests); Python AI tests passed (43 tests); API lint, AI Ruff, API typecheck, contracts check, Baseline R3 verification, CR-008 checksums, and `git diff --check` passed. The PostgreSQL integration run had 10/11 suites pass (77/80 tests); the three failures are existing Teacher response-shape assertions in `teacher.integration-spec.ts`, outside this Student/AI scope. The focused AIRequestLog PostgreSQL integration suite passed (4/4). Student A authenticated and the live Learning Analysis API returned HTTP 200 after deployment. Browser E2E was not run. The response texts are constrained to a small Vietnamese set; expanding personalized prose requires a model/runtime capable of reliably following free-form language constraints.
