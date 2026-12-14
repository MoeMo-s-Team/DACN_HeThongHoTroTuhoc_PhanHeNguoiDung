# CR-008 Implementation Plan

**Status:** PLAN REVIEW APPROVED; IMPLEMENTATION COMPLETE WITH KNOWN OUT-OF-SCOPE FAILURES
**Authority:** User approval of CP-008 and expanded scope on 2026-12-13  
**Scope:** Student Topic mastery, shared Lesson catalog/content, same-Topic StudyTask links, and effective mastery in Student AI inputs. Baseline R3 remains immutable. Teacher/Admin behavior is excluded.

## Outcome

Student Topic scores come from one backend calculation over immutable AssessmentResult and QuizAttempt histories. Existing attempts participate automatically. Student dashboard/results, all Student AI inputs, and quiz result views use the same effective score. Lessons remain Course→Topic resources independent of plans; task links point only to relevant existing lessons. Development seed expands the existing taxonomy without deleting data or rewriting historical question meaning.

**Plan Review:** Approved read-only reviewer verdict on 2026-12-13 after resolving schema-pack versioning, synthetic Attempt ownership, result reload semantics, and consistency details.

## Decisions

- Use dynamic derivation from AssessmentResult and QuizAttempt history rather than a mastery projection table. Existing attempts participate on the first read; no projection backfill or score migration is needed. Successful QuizAttempt creation changes the score on the next query.
- Formula: when both sources exist, 30% latest AssessmentResult + 70% mean of latest QuizAttempt per distinct Lesson in the Topic; a sole source is used as-is; no sources means no score. Retries replace only that Lesson's contribution. Preserve score classification thresholds.
- Use Prisma Decimal throughout calculation and classification, converting to API number only after classification. Select latest AssessmentResult by `evaluatedAt DESC, id DESC`; select latest per-Lesson QuizAttempt by `submittedAt DESC, id DESC` for deterministic ties.
- Place the calculation in a shared Student service used by dashboard, assessment-result, quiz submit/detail, Learning Analysis, Plan Generation, and Plan Adjustment. Adjustment currently sends no Topic scores; add current effective mastery for Topics represented in TODO tasks to the internal `STUDENT_STUDY_PLAN_ADJUSTMENT` input schema/payload using a versioned Schema Pack Release 2 overlay. Keep the new schema property optional for protocol compatibility, while NestJS always supplies it; set `promptVersion` to `stu-study-adjust-v2`. Keep output semantics, route, task key, model, task mutation fields, and Preview → Apply behavior unchanged. Do not modify immutable Release 1 schemas. Adjustment's expanded input requires renewed profile capacity/conformance verification; make no live AI success claim without it.
- Use one PostgreSQL Repeatable Read snapshot for each mastery read. During Quiz submission, lock the Student row, append the Attempt, then calculate mastery in the same Read Committed transaction; concurrent Quiz submissions by that Student serialize before the calculation. A later committed Attempt is reflected by the next read. No projection state can become stale.
- There is no AssessmentResult writer in current API source. Dynamic reads reflect a newly persisted AssessmentResult immediately without modifying source history or adding a parallel update path. Add a regression test that inserts a new latest result and observes it on the next read.
- Quiz attempt-detail GET returns current effective mastery for that Student/Topic. Historical before/after mastery is not promised after redirect/reload unless a durable snapshot is later approved; frontend displays current score/coverage only from backend fields.
- Task matching is deterministic, same-Topic, published Lesson only, based on meaningful title/goal overlap with Lesson title/description; no reliable match means null. AI never supplies lessonId. Apply uses existing transaction/ownership/context semantics. Adjustment re-evaluates links for existing TODO tasks without changing task status, Topic, title, or goal.
- Extend DACN synthetic-data scope validation to accept quiz-derived mastery only when it resolves to an owned stored Attempt against an approved seeded Lesson/Quiz/Topic for an approved active Student. Attempt ID may be generated; validate persisted owner, quiz/lesson/topic, score provenance, and seed IDs rather than requiring a fixed seed Attempt ID. Do not relax identity, goal, plan/task, Topic, or seed-reference guards; add allowed/denied tests.
- Keep existing Lesson/Quiz/Question IDs and existing question content when Attempts exist. Add questions with new stable IDs/positions; seed reruns must not delete Attempts or overwrite existing question semantics.
- Seed at least one quality lesson per each of 9 existing Topics, then target 18 total and about 5 questions per lesson if time permits. Use current Course and do not add taxonomy.

## Ordered implementation

1. **Release governance:** publish CR-008 v1.0 approved record from CP-008 and this approval; add downstream authority/traceability addendum and registry entry under `docs/implementation/releases/CR-008/`. Do not edit `docs/baseline/` or its manifest.
2. **Backend mastery first:** add pure Decimal-tested formula; add shared Student effective-score query/service; route dashboard and assessment-results through it; return current mastery on submit and owned attempt-detail GET; extend Adjustment input with effective mastery. Preserve ownership and leave Teacher services untouched.
3. **AI/schema guards:** create a versioned Release 2 overlay for strict Adjustment input and unchanged output schema; route Adjustment to Release 2 while all other tasks remain on immutable Release 1. Keep the added mastery field optional at the schema boundary; NestJS always includes it. Bump the task prompt version. Update API registry, runtime schema selection, release checksums and fixtures/validation tests. Extend synthetic-data scope tests without weakening approved seeded-reference safeguards. Confirm no model endpoint/output/task-key change; record required capacity/conformance re-verification.
4. **Consistency tests:** test historical attempts, same-Lesson retry, 30/70, single source, missing data, exact threshold classification, Topic/Student isolation, newly persisted AssessmentResult, deterministic ties, Repeatable Read behavior, concurrent appends, and all Student AI consumers using the same values. No projection/migration/backfill in approved strategy.
5. **Study Plan links:** add deterministic same-Topic Lesson matcher; integrate on plan Apply and adjustment Apply without accepting AI Lesson IDs. Test no-match null, cross-Topic exclusion, relevance, idempotent retry/replay protection, transaction rollback, and manual task status invariance.
6. **Catalog/content/seed:** group/filter lessons by Course/Topic; display actual effective score/coverage and lesson content using current layout/design system. Expand stable-ID seed to at least 9 lessons (one per Topic), target 18 and about 5 questions per Lesson if content and checks fit. Seed integration tests prove reruns preserve existing Attempt/Question IDs and meanings.
7. **Verification/demo:** run focused API and web tests; PostgreSQL integration tests for isolation/concurrency; baseline, contract, lint, typecheck, unit, integration, E2E and build gates as time permits. Inspect DB counts after safe idempotent seed. Demo login → mastery → catalog → lesson → quiz → result/reload → plan/task link. Separate AI payload/contract checks from a live runtime test.

## Main files/callers to inspect or update

- Backend: `student-dashboard.service.ts`, `student-lessons.service.ts`, `student-learning-analysis.service.ts`, `study-plan-generation.service.ts`, `study-plan-apply.service.ts`, `study-plan-adjustment.service.ts`, Student DTO/specs, `ai-synthetic-data-scope.ts`, and seed/integration tests. Schema only if justified.
- Internal AI contract: add scoped `ai/app/schemas/release2/` schemas for Adjustment input and unchanged output; update task schema-pack routing, API registry, runtime schema selection, runtime copies, and release checksums. Leave Release 1 byte-for-byte unchanged. No route/task-key/model/output semantics change; re-verify capacity/conformance before runtime certification.
- Frontend: `/sinh-vien/bai-hoc` catalog, lesson detail/result, dashboard, assessment results, quiz query invalidation, Study Task page; generated contracts if DTO changes require them.
- Governance: CR-008 release package, downstream registry addendum, cross-document audit. No frozen baseline edits.

## Acceptance and safety checks

- New successful QuizAttempt is persisted and changes only the submitting Student's Lesson Topic score; reload returns the same calculated value.
- New/latest AssessmentResult appears on the next score read; original assessment and attempt rows remain unchanged.
- Retries count once per Lesson; another Topic/Student is unaffected; concurrent appends remain deterministic by selected snapshot and tie order.
- Dashboard, Topic Results, Analysis, Generation, Adjustment payload, quiz result, and attempt detail use the same score function. Existing thresholds are unchanged.
- Synthetic AI scope permits only approved seeded Student/resources and valid source references; arbitrary/non-seed payload remains denied.
- Student without StudyPlan can browse. Catalog groups actual Course/Topic. Task links share Lesson Detail; unlinked tasks work; Quiz does not complete a task.
- Generated/adjusted task link is a relevant published Lesson of the same Topic or null. No AI-provided/fabricated IDs.
- Seed is repeatable and preserves the pre-existing QuizAttempt and question review meaning.
- Teacher/Admin behavior is unchanged. Baseline manifest verifies unchanged.

## Known constraints

- Three previously reported Teacher integration failures are reproduced by `SCR-TEA-002`, `SCR-TEA-003`, and `SCR-TEA-004`; they remain out of scope and are not fixed under CR-008.
- Runtime AI may be unavailable. Verify payload/contract separately from live AI runtime.
- Full 18-lesson content and every repository gate may exceed the 60-minute timebox; prioritize mastery correctness, consistency, and safe data preservation, then report actual counts/gates.

## Implementation completion evidence — 2026-12-13

- **Implemented:** dynamic Topic mastery; endpoint fields for Assessment and Quiz components/coverage; same-Student Quiz serialization and atomic attempt-plus-mastery response; catalog Topic filter; result mastery display/query invalidation; same-Topic relevant Lesson selection at plan/adjustment Apply; 11 Vietnamese lessons and 5 questions per lesson; Release 2 Adjustment input; generated OpenAPI/client types; no schema migration.
- **Development seed after two runs and live demo:** 1 Course, 9 Topics, 11 Lessons, 11 Quizzes, 55 Questions, 2 QuizAttempts (one pre-existing plus one live demo submission); 9/9 Topics have at least one published Lesson. One seed rerun was idempotent before the live demo submission.
- **PASS:** API unit 30 suites/289 tests; Web unit 22 files/119 tests; Student PostgreSQL integration assertions 77 passed, including historical Attempt, same-Lesson retries, new AssessmentResult, other-Student isolation and two simultaneous Quiz submissions. Overall integration command is not green because the three known Teacher assertions still fail.
- **PASS:** `pnpm --filter @dacn/api run typecheck`; `pnpm --filter @dacn/web run typecheck`; `pnpm exec turbo run typecheck`; `pnpm lint`; API/Web builds; `pnpm contracts:check`; Python `ai/.venv/bin/python -m pytest` (42 passed); `pnpm verify:baseline`; Release 2 schema checksum validation.
- **Browser evidence:** authenticated against the live development API, opened Catalog → Lesson → Quiz route, submitted a real Quiz Attempt via the browser to the backend, rendered/reloaded persisted result, opened Study Tasks and followed the Lesson link. Automated radio choice in the browser harness timed out; test used the live Quiz API from browser context. The radio interaction itself remains unverified.
- **AI evidence:** Analysis/Generation payload path reads the shared score through Student Results; Adjustment payload/schema and runtime contract tests pass. No live AI inference, generated Plan Preview, or live Plan Apply demo; runtime capacity remains uncertified.
- **No migration, projection, history rewrite, Teacher/Admin change, merge, or commit.** Full audit and known blockers are in `Cross_Document_Audit_CR-008_v1.0.md`.
