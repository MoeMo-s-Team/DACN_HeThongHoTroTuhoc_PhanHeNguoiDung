# Implementation Plan — Teacher Dashboard Data Coverage

**Authority:** Owner instruction 2026-12-23 and `docs/proposals/change-requests/CP-DRAFT-teacher-dashboard-data-coverage-2026-12-23.md`; frozen R3 baseline remains read-only.

**Scope:** Add explanatory source counts to `API-TEA-DASH-001` and `SCR-TEA-002`, retaining current metric formulas, Teacher–Class authorization, AI snapshot, routes, and visual system. No schema migration.

## Plan Review Gate

Verdict: APPROVED by independent read-only reviewer on 2026-12-23. The reviewer re-reviewed the current plan after the contract-preservation fix and found no blocking issues.

## Steps

1. Add failing Jest cases to `apps/api/src/teacher/teacher.service.spec.ts` for empty class and mixed data (duplicate assessments, Student with multiple Topic scores, missing score, missing plan, empty plan, plan with tasks). Add failing `apps/api/test/teacher.integration-spec.ts` assertion for the additive public response and existing authorization. Confirm the narrow tests fail for the missing fields.
2. Extend `ClassDashboardResponseDto`/`TopicAverageScoreDto` in `apps/api/src/teacher/teacher.dto.ts`. Compute counts inside `TeacherService.getDashboard` from the same latest Student–Topic map and current-plan task aggregation used by existing metrics. Return all zero counts for empty Class. Do not alter scores, rounding, warnings, AI input, or authorization.
3. Add failing Vitest assertion in `apps/web/app/giao-vien/teacher-ui.test.tsx` for count labels, Topic sample count, zero/N/A states. Confirm it fails. Render compact text under the existing metric cards and in the Weak Topic table in `class-dashboard.tsx`; update fixture data. Use the existing Editor Tech classes and mobile layout. Count values come only from the dashboard response.
4. Generate candidate OpenAPI and TypeScript transport types into a task-specific temporary directory using the repository's two generator commands. Before replacing anything, copy both current contract files to that directory, then compare current vs candidate. Confirm every difference is limited to new dashboard fields and that existing unrelated worktree deltas are present in the candidate. If the candidate would drop any existing content, merge safely or stop and report. Only after this check replace the two tracked files with the verified candidates; run `pnpm contracts:check` afterward. Do not run the overwrite-first `pnpm contracts:generate` on the currently modified files.
5. Run narrow unit and frontend component tests, backend integration tests, `pnpm verify:baseline`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, and `pnpm contracts:check`. Run `pnpm test:integration` if test database is available; report a concrete blocker otherwise. Browser/Playwright UI acceptance is reserved for Owner per the explicit request. Check `git diff` and status for unrelated changes, then report exact results and remaining risks.
