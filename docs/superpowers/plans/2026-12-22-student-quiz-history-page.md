# Student Quiz History Page Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:executing-plans` to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give Students a dedicated, filterable Quiz history page while keeping quiz submission, stored attempts, and result detail intact.

**Architecture:** Add an authenticated read endpoint to the existing `StudentLessonsService` that selects only the current Student's attempt summary rows and computes attempt numbers before applying filters. Return lesson filter options from the complete owned history so unpublished lessons remain selectable. Add a TanStack Query page under `/sinh-vien/lich-su-quiz`, add it to `StudentNavigation`, and remove only the inline history rendering from lesson detail.

**Tech Stack:** NestJS, Prisma, class-validator, generated OpenAPI TypeScript contracts, Next.js 15, TanStack Query, Vitest/Testing Library, Playwright.

**Spec:** `docs/proposals/change-requests/CP-012-student-quiz-history-page-and-filters.md` (approved by user on 2026-12-22); frozen constraints: `docs/baseline/Business_Rules_v1.4_baseline_rev1.md` (`BR-001`, `BR-016`), `docs/baseline/UI_Sitemap_v1.1_baseline.md`, and `docs/baseline/API_Specification_v1.5_baseline_final.md` (baseline remains read-only).

## Global Constraints

- Do not edit files in `docs/baseline/` or change `BASELINE_MANIFEST.sha256`.
- Use only the existing `/api/v1` NestJS boundary; do not add a BFF or direct database access from Web.
- The API derives `studentId` from `@CurrentUser()` and never accepts a Student ID filter.
- Lesson filter options come from the authenticated Student's complete attempt history, including lessons no longer published, and stay independent of active filters.
- Quiz attempts remain append-only; do not change Quiz submission, score calculation, stored review, or the existing result-detail route.
- Classification uses the existing `GOOD`, `NEEDS_REINFORCEMENT`, and `PRIORITY` score bands; do not add thresholds.
- The list endpoint must omit the answer-review JSON and calculate attempt numbers across all of that Student's attempts for each Quiz before applying filters.
- `submittedFrom` and `submittedTo` are ISO 8601 instants; date inputs map the Student's local start/end of day to UTC, and both ends are inclusive.
- Keep the screen keyboard-accessible and usable without horizontal page scrolling on narrow viewports.
- Do not add dependencies or database migrations.

## Review Focus

- Attempts from another Student must never appear; exercise the authenticated API using two Students with attempts on the same Quiz in Task 1.
- Filtering must not renumber a later attempt; exercise retries where a date/classification filter removes another attempt in Task 1.
- Same-day local date filters must include the full selected day, and reversed dates must return a validation error; exercise boundaries and invalid order in Tasks 1 and 2.
- Clearing filters must restore the full list, while a filter with no matches and a Student with no attempts show distinct states; exercise both in Task 2.
- Quiz submit and the existing result page must remain usable, and a newly submitted attempt must invalidate cached history; exercise menu → submit/result → history/filter/clear in Task 2.

---

### Task 1: Add the Student-owned Quiz history API

**Files:**
- Modify: `apps/api/src/student/student-lessons.dto.ts`
- Modify: `apps/api/src/student/student-lessons.controller.ts`
- Modify: `apps/api/src/student/student-lessons.service.ts`
- Test: `apps/api/src/student/student-lessons.service.spec.ts`
- Test: `apps/api/test/student-tasks.integration-spec.ts`
- Generate: `packages/contracts/openapi.json`
- Generate: `packages/contracts/src/generated/paths.ts`
- Generate: `packages/contracts/src/generated/components.ts`

**Interfaces:**
- `StudentQuizAttemptHistoryQueryDto` accepts optional `lessonId`, `submittedFrom`, `submittedTo`, and `classification` (`GOOD | NEEDS_REINFORCEMENT | PRIORITY`). Validate date-time strings and reject a range whose start is after its end.
- `StudentQuizAttemptHistoryItemDto` returns `id`, `lessonId`, `lessonTitle`, `attemptNumber`, `score`, `submittedAt`, and `classification`; `StudentQuizAttemptHistoryResponseDto` returns `{ items, lessons: { id, title }[] }`.
- `StudentLessonsService.quizHistory(user, filters)` backs `GET /api/v1/student/quiz-attempts`; it queries using `user.id`, selects no `review`, derives complete-history lesson options and per-Quiz attempt numbers before filtering, then returns newest-first rows.
- Existing quiz submission, per-lesson detail, and `GET /api/v1/student/quiz-attempts/{attemptId}` keep their current contracts.

- [x] **Step 1: Write failing service and PostgreSQL API tests**

In `student-lessons.service.spec.ts`, add mocked `quizAttempt.findMany` and tests that assert the query is scoped to `student.id`, omits `review`, returns newest first, numbers two attempts for one Quiz as 2 then 1, and keeps numbering unchanged when filters remove an attempt. Cover lesson, inclusive range, each classification, combined filters, no matches, reversed range rejection, and lesson options remaining available after filtering or lesson unpublishing.

- [x] **Step 2: Add failing PostgreSQL API assertions before adding the endpoint**

Extend the existing quiz fixture in `student-tasks.integration-spec.ts`. Submit retries under two Student tokens on the same Quiz and assert the list is owner-scoped, newest first, correctly numbered, filterable by lesson/date/classification, returns history and filter options when its lesson is unpublished, and returns HTTP 400 for a reversed range.

- [x] **Step 3: Run the focused service tests and confirm they fail for the missing method**

Run: `rtk pnpm --filter @dacn/api exec jest --runInBand --runTestsByPath src/student/student-lessons.service.spec.ts`
Expected: FAIL because `quizHistory` and the history query behavior do not exist yet.

- [x] **Step 4: Run the PostgreSQL integration suite and confirm the route assertion fails**

Run: `rtk pnpm --filter @dacn/api test:integration`
Expected: the existing integration tests pass and the new collection-route assertion fails because the route is not implemented. The runner executes the complete integration suite; it does not forward a single test-file filter.

- [x] **Step 5: Implement DTO validation, history service, and route**

Add the query and response DTOs, use the existing `classifyAssessmentScore`, and add authenticated `GET /student/quiz-attempts` to `StudentLessonsController`. Keep filtering on server-owned data and preserve existing route/response behavior.

- [x] **Step 6: Run the focused service and PostgreSQL integration tests**

Run: `rtk pnpm --filter @dacn/api exec jest --runInBand --runTestsByPath src/student/student-lessons.service.spec.ts`
Expected: PASS for the new list, ownership, numbering, classification/date filters, and invalid range behavior; existing quiz submission tests remain green.
Run: `rtk pnpm --filter @dacn/api test:integration`
Expected: PASS; each API row is owner-scoped and the endpoint applies all filters and ordering.

- [x] **Step 7: Regenerate and check shared contracts**

Run: `rtk pnpm contracts:generate && rtk pnpm contracts:check`
Expected: PASS with the new Student history GET operation and DTOs present in generated OpenAPI/TypeScript contracts.

### Task 2: Move history to the new Student page

**Files:**
- Create: `apps/web/app/sinh-vien/lich-su-quiz/page.tsx`
- Create: `apps/web/app/sinh-vien/lich-su-quiz/student-quiz-history.tsx`
- Create: `apps/web/app/sinh-vien/lich-su-quiz/student-quiz-history.test.tsx`
- Modify: `apps/web/app/sinh-vien/student-navigation.tsx`
- Modify: `apps/web/app/sinh-vien/student-navigation.test.tsx`
- Modify: `apps/web/app/sinh-vien/bai-hoc/[lessonId]/student-lesson-detail.tsx`
- Modify: `apps/web/app/sinh-vien/bai-hoc/[lessonId]/quiz/student-lesson-quiz.tsx`
- Modify: `apps/web/e2e/student-tasks.spec.ts`

**Interfaces:**
- `StudentQuizHistory` consumes the generated `StudentQuizAttemptHistoryResponseDto`, requests `/student/quiz-attempts` with only active filters, and uses its complete-history `lessons` options regardless of the active filters.
- The page uses `AuthenticatedHome role="STUDENT"`; navigation uses `currentPath="/sinh-vien/lich-su-quiz"` and labels the link `Lịch sử Quiz`.
- Quiz submission invalidates the `['student', 'quiz-attempts']` query prefix after a successful submit.
- Lesson detail retains its quiz and score/status data but no longer renders the history heading/list.

- [x] **Step 1: Write failing component, navigation, and E2E assertions**

In `student-quiz-history.test.tsx`, assert newest-first rows with lesson name, `Lần N`, local submitted time, score/classification, and the existing result URL. Add filter, clear, empty/no-match, error, date boundary, and reversed-date tests. Assert complete-history lesson options remain available under a no-match filter. Update `student-navigation.test.tsx` to assert the new active menu link. Update the existing `student-tasks.spec.ts` flow so lesson detail has no history block, then navigate from the menu, filter/clear, and open the existing result page.

- [x] **Step 2: Run focused Web tests and confirm they fail on missing UI**

Run: `rtk pnpm --filter @dacn/web exec vitest run app/sinh-vien/lich-su-quiz/student-quiz-history.test.tsx app/sinh-vien/student-navigation.test.tsx`
Expected: FAIL because the history component and menu entry do not exist.

- [x] **Step 3: Run the updated E2E flow and confirm the new route is unavailable**

Precondition: `TEST_DATABASE_URL` is configured for the isolated E2E database; do not print its value.

Run: `rtk pnpm --filter @dacn/api test:e2e:prepare`
Run: `rtk bash -lc 'E2E_API_PORT=3201 E2E_WEB_PORT=3200 pnpm --filter @dacn/web exec playwright test --grep "Student learns a lesson" --workers=1'`
Expected: FAIL at the missing menu/page interaction, not at quiz submission or the existing result page. If the isolated DB is unavailable, report E2E as BLOCKED and continue only with independent checks.

- [x] **Step 4: Implement the route, filter UI, menu link, and inline-history removal**

Create the authenticated route and TanStack Query screen. Use visible form labels, responsive list items, existing `assessmentClassificationLabel`, distinct loading/error/no-attempt/no-match states, an apply action, and `Xóa bộ lọc`. Add the menu entry after `Bài học`. Remove only the lesson-detail history section and invalidate history queries after quiz submission succeeds.

- [x] **Step 5: Run focused Web component and navigation tests**

Run: `rtk pnpm --filter @dacn/web exec vitest run app/sinh-vien/lich-su-quiz/student-quiz-history.test.tsx app/sinh-vien/student-navigation.test.tsx`
Expected: PASS for list order, links, filter application/reset, local date boundaries, empty/error states, and active navigation.

- [x] **Step 6: Run the focused Student E2E flow after implementation**

Precondition: `TEST_DATABASE_URL` is configured for the isolated E2E database; do not print its value.

Run: `rtk pnpm --filter @dacn/api test:e2e:prepare`
Run: `rtk bash -lc 'E2E_API_PORT=3201 E2E_WEB_PORT=3200 pnpm --filter @dacn/web exec playwright test --grep "Student learns a lesson" --workers=1'`
Expected: PASS for menu navigation, attempt creation, filters/clear, and opening the existing result page. If the isolated DB is unavailable, report E2E as BLOCKED.

### Task 3: Run repository gates

**Files:**
- No additional source files; verification only.

- [x] **Step 1: Verify frozen baseline integrity**

Run: `rtk pnpm verify:baseline`
Expected: PASS; no frozen baseline file or manifest was changed.

- [x] **Step 2: Run repository test, lint, typecheck, and build gates**

Run: `rtk pnpm lint && rtk pnpm typecheck && rtk pnpm test && rtk pnpm build`
Expected: PASS for all gates; report any relevant failure or blocked command explicitly.

- [x] **Step 3: Review the final diff for scope and generated contract drift**

Run: `rtk git diff --check && rtk git status --short`
Expected: no whitespace errors; only CP-012, this plan, Student Quiz API/UI/tests, and generated contract artifacts are changed.
