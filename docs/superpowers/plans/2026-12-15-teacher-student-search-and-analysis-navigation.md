# Teacher student search and AI result navigation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Implement the owner-approved CP-009 roster controls and actionable AI result presentation.

**Architecture:** Use the existing Next.js client, TanStack Query and NestJS REST endpoints. Filtering/sorting selects already-authorized roster rows using backend fields. Independent roster lookup resolves safe links in the existing analysis result; backend remains authoritative for metrics and access.

**Tech Stack:** TypeScript, React, Next.js, Tailwind, TanStack Query; Vitest for pure functions; NestJS/Jest/Prisma/PostgreSQL for backend regression.

**Spec:** `docs/proposals/change-requests/CP-009-teacher-student-search-and-analysis-navigation.md` (owner-approved conversation scope).

## Global Constraints

- Frozen `docs/baseline/` and `BASELINE_MANIFEST.sha256` are read-only. No API/schema/runtime/model/prompt changes.
- Retain current dirty feature-branch work: this slice depends on uncommitted CP-004/005/006/007 implementation. Work in the existing feature checkout, make only scoped edits, and do not stage or commit unrelated work.
- Owner performs browser/UI acceptance; no browser UI or Playwright execution. Agent runs pure non-rendering selection tests, backend tests and static/build checks.
- No production backend changes are expected; strengthen tests of the existing backend contract instead.
- Record actual commands/results and skipped root UI test gates in an implementation report. Do not describe manual UI acceptance as passed.

## Review Focus

1. `null` versus numeric zero, equal metric ties and API order preservation.
2. Vietnamese names with Đ/đ, decomposed accents, whitespace and combined filters.
3. Unknown IDs, duplicate names, roster loading/failure and stale class navigation must never yield guessed links.
4. Search parameters survive detail Back navigation and do not enter API queries; invalid sort does not crash.
5. Analysis/save remain available despite lookup failure; existing `analysisRef` expiry/consume semantics and authorized detail access remain intact.

### Task 1: Roster selection and controls

**Files:**
- Create `apps/web/app/giao-vien/student-list-controls.ts` (pure URL parsing and selection).
- Create `apps/web/app/giao-vien/student-list-controls.test.tsx` (node environment; no DOM/rendering).
- Modify `apps/web/app/giao-vien/lop-hoc/[classId]/sinh-vien/class-students.tsx`.
- Modify its `page.tsx` to provide Suspense around the search-param consumer if needed.

**Interfaces:**
- `StudentListControls = { query: string; attentionOnly: boolean; overdueOnly: boolean; sort: StudentListSort }`.
- `StudentListSort = 'default' | 'score-asc' | 'score-desc' | 'completion-asc' | 'completion-desc'`.
- `parseStudentListControls(params: URLSearchParams): StudentListControls`.
- `updateStudentListParams(params: URLSearchParams, controls: Partial<StudentListControls>): URLSearchParams` merges a patch into the latest URL selection, preserves unrelated parameters and omits defaults.
- `selectStudents(items: readonly ClassStudentItemDto[], controls: StudentListControls): ClassStudentItemDto[]` returns an independent array, no authoritative business calculations.

- [x] Write pure tests first: accent/case/whitespace matching including Đ, conjunctive search and flags, one overdue task without attention, backend flag honored regardless of rounded metric, all sort directions, null last including zero, deterministic ties, no input mutation, default order, invalid/default URL params and unrelated-param preservation.
- [x] Run `pnpm --filter @dacn/web exec vitest run app/giao-vien/student-list-controls.test.tsx`; observe failure for missing helper, then implement helpers and rerun green.
- [x] Wire accessible labeled search, checkbox filters, sort select, reset, visible/total count and separate no-match state into the current table. Use immediate local React control state, `useSearchParams`/`usePathname`, and synchronous native `window.history.replaceState` for these client-only URL controls, preserving unrelated params. Compute each patch from the current `window.location.search` rather than the previous render, so quick edits compose before React/router refresh. Synchronize local state on search-param changes from the latest browser location. Add a pure patch-composition test for rapid successive changes before a rerender; owner verifies fast typing/toggling in the browser. Keep query key/API request unchanged. Use Suspense at page boundary. Do not change existing API order by default or hide loading/errors. CP-009 promises **browser Back** restoration only: navigating by the existing detail breadcrumb starts a fresh roster view; do not change that breadcrumb or add return URLs. Manual acceptance verifies browser Back from detail and direct detail entry separately.

### Task 2: Analysis sections, safe names and recommendation cards

**Files:**
- Create `apps/web/app/giao-vien/analysis-student-reference.ts` and `.test.tsx` for pure lookup/path logic (node environment).
- Modify `apps/web/app/giao-vien/lop-hoc/[classId]/phan-tich-ai/class-analysis.tsx`.
- Inspect its `page.tsx` and preserve the existing `key={classId}` on `ClassAnalysis`, ensuring mutation results/name lookup never carry across class navigation; no edit needed while that key exists.

**Interfaces:**
- `resolveAnalysisStudent(classId: string, studentId: string, roster: ClassStudentsResponseDto | undefined): { fullName: string; href: string } | undefined` returns a link descriptor only for a matching class and member ID, encoded with `encodeURIComponent`.
- Consume roster via shared key `['teacher', 'class', classId, 'students']`; query independently when a result includes student references. Treat lookup failure as non-fatal for analysis/save.

- [x] Test missing roster, class mismatch, unknown member, duplicate names distinguished by ID, complete-roster names absent from dashboard flags, and opaque path encoding; run red then implement helper and run green.
- [x] Replace plain names with safe links, keeping dashboard/ID fallback as plain text. A reference that cannot be resolved displays the explicit text “Chưa có liên kết chi tiết”; owner manual cases distinguish unknown member after successful lookup from pending/failed lookup. Include contextual lookup loading/error/retry feedback; do not create guessed links during pending/error states. Preserve the existing page child key by class ID to reset analysis/save mutations across class changes.
- [x] Present summary and the four collections as labeled bordered sections; use a responsive square-card grid for recommendations, containing only API title/description. Retain empty-state text, processing/error/save/expiry behavior and system-data separation.

### Task 3: Backend regression and handoff

**Files:**
- Modify `apps/api/test/teacher.integration-spec.ts` only with focused regression tests; keep existing fixtures and tests.
- Adapt the existing navigation mock in `apps/web/app/giao-vien/teacher-ui.test.tsx` to expose the newly used pathname/search-param hooks; do not execute those UI tests in this task.
- Create `docs/implementation/Teacher_Search_and_AI_Result_Navigation_CP009.md` for results and manual acceptance steps.

- [x] Add regression assertions that roster returns complete identities, numeric metrics and `null`/false/zero for missing data; roster member IDs open the matching authorized detail; foreign Teacher/Student/missing token/disabled Teacher cannot read roster/detail. Restore any temporary fixture changes in `finally`.
- [x] Run API unit tests, then `pnpm test:integration` using the existing runner which checks a separate `TEST_DATABASE_URL`, deploys migrations to that test DB, and runs PostgreSQL tests. Never use the development DB. No external AI calls; use existing mocks.
- [x] Run baseline verification, root lint, root typecheck, root build; run the two pure function test files. Root `pnpm test` and browser `pnpm test:e2e` are intentionally not run because they include UI tests assigned to owner; API unit suite and pure tests are the scoped replacement.
- [x] Request an independent read-only reviewer for the exact CP-009 file set, distinguishing pre-existing dirty changes. Resolve material issues and rerun affected checks.
- [x] Write actual results, open limitations and manual cases: Vietnamese search, AND filters, all sorts/N/A, reset/browser Back (the detail breadcrumb opens the default list), direct detail entry, AI names → detail, unknown-ID unavailable-detail indication, roster error fallback, class changes resetting results, cards/mobile/keyboard, save/expiry. Leave manual results pending.

## Plan Review Gate

**Approved (revision 2)** — 2026-12-15, independent read-only reviewer `cp009_plan_review` (`reviewer`, `gpt-6-sol`, medium) re-approved the rapid-edit fix: immediate local control state, synchronous native history URL replacement and a pure composition regression. No blocking plan findings remain.

## Execution record

- Preflight: feature branch `feature/My/teacher-ai-analysis`; existing uncommitted work retained in place. CodeGraph unavailable (only `.gitignore`); RTK unavailable, use direct commands.
- Preflight backend: four Teacher unit suites, 22 tests passed. PostgreSQL healthy. pnpm/Docker required execution outside sandbox due to local store/pipe access restrictions.
- Execution uses `superpowers:executing-plans` and `superpowers:test-driven-development`; owner approval authorizes execution after Plan Review Gate.
- Tasks 1/2 first pass: 16 pure tests passed, root lint/typecheck passed. Final reviewer requested the rapid-edit fix documented above; no other material code finding. Backend integration still running; full unit suite has two pre-existing unrelated stale test expectations/mocks (record separately).
- Final: rapid-edit regression observed RED→GREEN; 17 pure tests, 34 Teacher unit tests and 30 Teacher PostgreSQL integration tests passed. Root lint/typecheck and application build targets passed. Full API unit suite has two stale test failures; full integration and isolated Student concurrency rerun have two transaction-start failures. Raw baseline checksums fail for CRLF while all canonical LF and committed checksums match. Root Prisma generation is blocked by a loaded DLL; build targets succeeded with the existing client. See `docs/implementation/Teacher_Search_and_AI_Result_Navigation_CP009.md` for commands, ownership, exact limitations and pending owner UI acceptance. No baseline changes, unrelated-code fixes, commit, deployment or service restart.
