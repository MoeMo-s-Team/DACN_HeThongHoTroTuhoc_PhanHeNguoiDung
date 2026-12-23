# Practice Quiz Isolation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Separate Teacher practice recommendations from lesson quizzes and Topic mastery, including legacy recommendations.
**Architecture:** Preserve practice entities and history. Restrict authoring to NONE/CUSTOM, stop reading lesson attempts in practice responses, and remove lesson navigation from Teacher/Student practice UI. Preserve Student lesson quiz submission/mastery/task behavior.
**Tech Stack:** NestJS/Prisma/PostgreSQL, Next.js/React Query, Jest, Vitest, Playwright.
**Spec:** `docs/proposals/change-requests/CR-DRAFT-Practice-Quiz-Isolation-2026-12-23.md`, explicitly authorized by user on 2026-12-23.

## Global Constraints

- No frozen baseline edits, destructive history changes, database migration, AI generation, or Teacher score formula changes.
- Preserve existing class/student ownership, publication, optimistic versioning, quiz idempotency and PDF validation.
- Inputs NONE/CUSTOM only; non-null lessonId/selectedQuizId rejected (including old clients). Read contracts retain LESSON for legacy records.
- Old PUBLISHED records remain immutable and usable for PDF/completion; LESSON latestScore null/history empty.
- Work on current feature branch; preserve unrelated `docs/report/`. No push/merge required.
- Parent execution: implementer role is fixed at medium, incompatible with required high; independent reviewer is gpt-6-sol/medium read-only.

## Review Focus

1. Legacy READY must be able to return to DRAFT without being trapped by stricter validation; then explicitly save cleared references before READY/publish.
2. Existing NONE/CUSTOM records may also carry lessonId. Explicit save clears it; published display must not navigate to lessons.
3. Both list/detail and Teacher history must stop querying lesson attempts; no changes to actual QuizAttempt rows.
4. CUSTOM score 100/retry/retake and complete with populated plans/assessments must leave Topic mastery and learning state unchanged.
5. Old LESSON mode must never be silently submitted as a valid publish; draft UI explains conversion and published UI explains retirement.

## Task 1: Backend boundary and legacy compatibility

**Files:** `apps/api/src/practice/practice.dto.ts`, `practice.service.ts`, `practice-attempts.service.ts`; new `practice-isolation.spec.ts`; `apps/api/test/practice.integration-spec.ts`.
**Interfaces:** Existing create/update/publish/list/get/history routes stay. Write DTO quizMode enum NONE/CUSTOM; read enum NONE/LESSON/CUSTOM. Nullable legacy IDs allowed only null/omitted on write. Existing validation error shape remains.

- [ ] Add unit tests covering DTO rejection of LESSON/non-null IDs; service create/update/publish defense; legacy READY→DRAFT; subsequent explicit conversion; legacy list/detail/history no lesson attempt reads. Run and record expected assertion failures.
- [ ] Restrict content validation and clear nullable references only in explicit accepted writes; remove lesson score aggregation. Allow status-only READY→DRAFT after authorization/version checks without revalidating retired content; no content changes in that transition. Preserve normal READY content-edit protection.
- [ ] Make Teacher attempt history CUSTOM-only; leave access checks before empty history returns.
- [ ] Adjust integration default fixtures to no lessonId; seed legacy records directly instead of using newly forbidden authoring. Replace old LESSON-history expectations with retirement/history preservation tests, including two recommendations sharing the same Student/Quiz: both return null/empty before and after a new lesson attempt while QuizAttempt history remains intact. Add rejection and legacy transition tests.
- [ ] Add populated-state isolation integration test: baseline assessment, lesson QuizAttempt, current plan/TODO task; submit custom high score, retry, retake, fetch history, complete; compare before/after authoritative records and Student mastery; check Teacher results unchanged. Cleanup only owned test records. Reuse MVP Course for actual mastery coverage where needed.
- [ ] In the populated-state test, subsequently submit the actual lesson quiz successfully via the Student endpoint with correct answers, assert a new QuizAttempt, increased mastery using 30/70 and matching TODO task completed when mastery >=80; Teacher AssessmentResult score remains unchanged. The custom quiz phase must not have completed this task first.
- [ ] Run targeted backend tests; diagnose Prisma generated-client drift without changing unrelated Admin code.

## Task 2: Teacher and Student practice UI

**Files:** `apps/web/app/giao-vien/practice-form.tsx`, `practice-attempt-history.tsx`; `apps/web/app/sinh-vien/de-xuat-luyen-tap/[recommendationId]/student-practice-detail.tsx`; relevant practice list/copy surfaces; new/updated component tests in those folders and existing practice E2E.
**Interfaces:** Form writes lessonId:null, selectedQuizId:null, NONE/CUSTOM; no Lesson detail/picker queries. Retain `practice-resources?limit=1` for Topic discovery in form and assignments filters. Legacy read mode remains distinguishable via original record. Keep existing resource API and unused picker file rather than delete routes without separate authority.

- [ ] Add failing component tests: no lesson picker/links in form, preview, Student detail; NONE/CUSTOM choices; explicit null refs on saving old draft; legacy READY disables publish until converted; read-only retirement notices; score isolation helper text; PDF/custom quiz and completion controls remain.
- [ ] Remove lesson state/query/picker/preview/link/copy references from active form. Keep the common form and editor, initialize editable legacy LESSON selection as NONE with explanatory notice, and disable old READY publish. Existing READY→DRAFT then save handles conversion.
- [ ] Remove Student lesson navigation in all modes; show retired notice on LESSON and score isolation text on CUSTOM; display Teacher history only for CUSTOM; remove obsolete lesson-history explanatory prop.
- [ ] Update affected UI/E2E fixtures and assertions; exercise author→preview→publish→student custom quiz→history/completion. Verify Student lesson retake remains separately accessible.
- [ ] Run focused Vitest and API regression tests before broader checks.

## Task 3: Contract, independent review and verification

**Files:** `packages/contracts/openapi.json`, `packages/contracts/src/generated/openapi.ts`, this plan and scoped completion evidence.

- [ ] Regenerate OpenAPI/types through existing tooling; verify write enum and legacy read enum; retain resource routes and legacy columns.
- [ ] Run `pnpm verify:baseline`, lint, typecheck, test, build, integration and e2e (Windows pnpm.cmd or exact local tool equivalents if launcher blocked). Tests use TEST_DATABASE_URL only; never reset development DB. Inspect failed checks and distinguish environment limits from code failures.
- [ ] Use a fresh reviewer gpt-6-sol/medium/read-only for the final diff, spec compliance and regressions. Fix relevant findings with failing tests first.
- [ ] Record commands, results and remaining limits; final diff confirms no baseline/history changes or unrelated files included. Leave work reviewable without push/merge.

## Plan Review Gate

Approved by read-only reviewer `01a2a134-7761-76d1-a7c2-68f3cec4002c` (gpt-6-sol/medium), 2026-12-23, after clarification of Topic discovery and adding shared legacy references/real lesson retake regression checks. No product code edited before approval.

## Execution evidence

2026-12-23 continuation checkpoint:

- Implemented backend write restriction and legacy READY-to-DRAFT conversion; removed lesson-attempt aggregation from practice detail/list/history. Added unit and integration cases for authoring rejection, shared legacy links, stale NONE/CUSTOM links, and populated mastery/task isolation followed by a real lesson quiz submission.
- Removed lesson picker/navigation from the active Teacher and Student practice surfaces, updated the Teacher list label, added UI component coverage, and regenerated OpenAPI/types. Kept the resource route and legacy storage.
- PASS: API Jest unit suite (44 suites, 477 tests); focused UI isolation Vitest (7 tests); API and web ESLint; API TypeScript check/build; web source typecheck; Next.js production build; LF-normalized baseline hashes (12 entries); independent read-only code review.
- BLOCKED: PostgreSQL integration and Playwright E2E verification. `TEST_DATABASE_URL` points to localhost:5433, which was unreachable; Docker daemon was unavailable. The new populated-state integration assertions have not been executed.
- FAIL outside changed scope: full web Vitest had 11 failures in `student-dashboard.test.tsx` because its practice-list mock lacks `items` (`StudentPracticePanel` reads `query.data.items.length`). The focused isolation suite passed. `pnpm.cmd` was blocked by its store lock, so installed local binaries were used.
- `pnpm verify:baseline` is unavailable on Windows because `sha256sum` is missing. Raw checkout hashes mismatch the manifest due to CRLF conversion; all 12 hashes match after in-memory LF normalization. No baseline file was edited.
