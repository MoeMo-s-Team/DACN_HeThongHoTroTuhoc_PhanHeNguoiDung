# Seed legacy Topic snapshot regression fix

## Outcome and boundaries

Allow existing development databases to rerun `pnpm db:seed` when saved reports contain the legacy Databases Topic ID. Preserve saved JSON snapshots exactly and preserve the existing live Topic consolidation behavior. No baseline, API, UI, report content, scoring formula, or schema changes. Existing unrelated CP-011 edits remain untouched.

## Authority and diagnosis

- BR-030 and BR-045/046, FR/UC-TEA-008, SCR-TEA-006: saved report history reads stored JSON, without live Topic resolution. `TeacherHistoryService.getReport` confirms this boundary.
- Approved CR-008 requires idempotent seed without deleting Student data/history or rewriting existing question semantics. Existing seed integration tests authorize consolidation of the known legacy Topic's live references.
- Current `seed.ts:428` also rejects JSON snapshot references, although those JSON fields have no Topic FK and need no rewriting to retain history. Current database has two such Teacher reports, zero FeedbackAnalysis references, ten legacy assessments and three legacy tasks.
- Preserve fail-closed validation for unexpected Topic identities and duplicate names. Never delete reports or rewrite snapshots. Existing FK constraints continue to reject unhandled dependencies atomically.

## Steps

1. Extend the real PostgreSQL legacy-consolidation integration fixture with Teacher and Admin saved snapshots containing the legacy Topic ID. Seed twice and assert unchanged full report rows, learning history, question semantics, and existing canonicalization/idempotency assertions. Add a duplicate-name fixture asserting failure and rollback.
2. Run the narrow integration tests against the guarded separate test database and observe the snapshot regression fail before production changes. Use the installed native pnpm executable on PATH to satisfy the existing Windows subprocess helper; do not modify the runner for this task.
3. Remove only the snapshot-reference rejection/query from consolidation. Retain identity/duplicate-name validation and the existing transaction and live-reference updates. Add rationale that historical JSON remains unchanged.
4. Run seed integration suite and Teacher history unit regression; request independent read-only code review and resolve findings. Run applicable API/root lint, typecheck, unit, build, integration and baseline checks, reporting any unrelated failures. No browser tests: no UI/critical browser-flow change.
5. Rerun development seed, capturing only redacted errors and report/learning-history hashes/counts before/after to verify real database preservation; rerun seed for idempotency. Report precise results and remaining unrelated CP-011 gates. No commit/push requested.

## Plan Review Gate

Approved by independent read-only `seed_plan_review` reviewer on 2026-12-22. Technical bugfix within approved behavior; Proposal Mode not needed. Before development seed, check CP-011 recommendation FKs to legacy Topic; do not silently rewrite any such dependency.

## Execution evidence

- RED: legacy-consolidation integration fixture failed with the exact snapshot-reference veto before the fix.
- GREEN: all 9 seed integration tests passed, including unchanged complete Teacher/Admin report rows after two seeds and duplicate-name rollback. Used native pnpm on PATH and the guarded separate test DB with isolated temporary schemas.
- Independent read-only code review: Approved, no blocking findings. Clarified the comment to include temporary contexts.
- Development DB: no legacy CP-011 recommendation FK. Seed returned exit 0 three times. First run retained both full Teacher report rows, all 127 assessments (only expected legacy Topic reassignment), and all 9 plans; added the previously missing 14 Lessons/70 questions. Existing seedLessons logic also linked its designated fixture task to its Lesson; the first strict task-row comparison detected this expected existing seed side effect. Two subsequent runs passed full row/hash preservation for all 28 tasks, 127 assessments, 9 plans, 2 Teacher reports, 70 questions and 14 lessons. Legacy Topic no longer exists. No report was rewritten or deleted.
- API unit suite: 42 suites / 449 tests passed. Root lint and typecheck passed. `git diff --check` passed; no baseline diff.
- Native `verify:baseline` cannot find sha256sum. Raw WSL hashing reports the existing 12 CRLF mismatches; read-only LF-normalized comparison matched 12/12 manifest entries. No frozen files or manifest changed.
- First root build attempt hit Windows EPERM renaming Prisma's DLL while integration was running; root `build` retry after integration passed (API compiled, web cache hit).
- Non-seed integration: 10 suites passed / 1 failed; 96 tests passed / 2 failed. Including the seed suite run separately: 105 passed / 2 failed. Both failures are in `student-ai-apply-concurrency.integration-spec.ts`: `serializes simultaneous generation applies with the same reference and replays one persisted plan` and `rejects a simultaneous apply using the consumed reference with a different normalized payload`. Both received Prisma transaction-start timeouts, consistent with the previously recorded CP-011 blocker. This seed fix does not address Student AI transaction timing; full repository integration is not green.
- Browser/renderer tests not run: no UI changes in this fix, and owner acceptance remains separately scoped to CP-011. No commit/push, baseline edits, or unrelated code changes made.
