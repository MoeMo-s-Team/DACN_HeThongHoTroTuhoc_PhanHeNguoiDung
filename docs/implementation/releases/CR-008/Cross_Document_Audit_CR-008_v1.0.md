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
