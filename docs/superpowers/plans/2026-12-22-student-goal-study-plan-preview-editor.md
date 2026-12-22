# Student Goal Page Study Plan Preview Editor Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the Student plan preview on the learning goals page editable for all approved task fields, show the linked lesson, and hide the goal form while preview is open.

**Architecture:** Keep generation and preview state in the existing `StudyPlanGeneration` component and coordinate the goal form through a preview-open callback. Extend only the existing Apply request for optional task-goal edits, preserving backend validation, transaction, fingerprint replay, and synthetic-preview restrictions. Load lessons from the existing Student lessons API and use the existing match semantics for display.

**Tech Stack:** Next.js 15, React, React Hook Form, TanStack Query, NestJS, class-validator, Prisma, Jest, Vitest, Playwright, generated OpenAPI TypeScript contracts.

**Spec:** `docs/proposals/change-requests/CR-DRAFT-Student-Goal-Plan-Preview-Editor-2026-12-22.md` (user approved 2026-12-22)

## Global Constraints

- Keep `POST /api/v1/student/study-plans/generate`, its request/response, prompt, model, AI task, and AI logic unchanged.
- Preserve Apply confirmation, reject behavior, navigation, apply-time validation, atomic mutation, and idempotent replay.
- Preserve `textEditsAllowed: false`: all plan/task editor fields stay read-only and Apply sends no edits.
- Preserve CP-002 synthetic-preview restrictions for free-text edits.
- Backend remains authoritative for validation, ownership, persistence, and linked-lesson selection on Apply.
- No database migration; reuse `StudyTask.goal` and the authenticated `GET /api/v1/student/lessons` endpoint.
- Keep the editor usable on narrow screens without document-level horizontal overflow.
- Do not edit frozen files under `docs/baseline/`.

## Review Focus

- Blank or whitespace-only task goals must fail validation and must not be persisted. Test DTO trimming/rejection and Apply service validation.
- A consumed preview with the same normalized goal edit must replay once; a different goal edit must conflict without creating a second plan. Test the service and PostgreSQL Apply integration.
- Previews with `textEditsAllowed: false` must keep all plan/task fields locked and send only `planPreviewRef`; backend must still reject changed synthetic text. Test UI and service behavior.
- Linked lessons must match only published lessons in the task's Topic, follow the current title/goal ranking and tie-break rules, and update when editable task text changes. Test the visible lesson column.
- Invalid plan/task title, goal, duration, priority, or due date must show a field-level error, keep the preview open, and block Apply. Test each field with an invalid value.
- Keyboard focus must reach every editor control in visual order, and validation errors must be announced through the field's `aria-describedby`. Test Tab order and error association.

---

### Task 1: Extend the Apply contract to accept task goal edits

**Files:**
- Create: `apps/api/src/student/study-plan-apply.dto.spec.ts`
- Modify: `apps/api/src/student/study-plan-apply.dto.ts`
- Modify: `apps/api/src/student/study-plan-apply.service.ts`
- Modify: `apps/api/src/student/study-plan-apply.service.spec.ts`
- Modify: `apps/api/test/student-ai-apply-concurrency.integration-spec.ts`
- Generate: `packages/contracts/openapi.json`
- Generate: `packages/contracts/src/generated/openapi.ts`

**Interfaces:**
- Consumes: existing `ApplyStudyPlanRequestDto`, `StudyPlanTaskEditDto`, and `StudyPlanApplyService.apply`.
- Produces: optional trimmed `StudyPlanTaskEditDto.goal`; omitted goal keeps the server preview value; supplied goal is normalized, validated, persisted, and included in replay identity.

- [x] **Step 1: Add failing DTO and service tests**

  Add tests that `goal` is optional, is trimmed by DTO transformation, rejects whitespace-only input, and that Apply persists a trimmed changed goal. Change the service replay test to use a goal edit and assert an identical edit replays once while a different edit is rejected. Add a CP-002 synthetic-preview test that rejects a changed goal without creating a plan.

- [x] **Step 2: Add a failing PostgreSQL replay test**

  In `student-ai-apply-concurrency.integration-spec.ts`, use `preview-task` from `createPreview`. Apply once with a padded task goal, retry the consumed reference with the same normalized goal and assert `replayed: true` plus the same plan/task IDs, then retry with a different goal and assert conflict and one saved plan.

- [x] **Step 3: Run the focused API tests and confirm the new assertions fail for the missing goal behavior**

  Run: `pnpm --filter @dacn/api test -- src/student/study-plan-apply.dto.spec.ts src/student/study-plan-apply.service.spec.ts`

- [x] **Step 4: Run the PostgreSQL integration test before implementation**

  Run: `pnpm test:integration`
  Expected: the new task-goal Apply/replay assertions fail because the current Apply path does not normalize task-goal edits.

- [x] **Step 5: Implement goal validation and normalization**

  Add optional trimmed non-empty `goal` validation to `StudyPlanTaskEditDto`. In `applyEdits`, use the edited goal only when supplied and include it in non-empty validation and normalized payload. Update `hasDacnTextEdits` to reject changed goal text for synthetic previews. Keep omitted edits unchanged.

- [x] **Step 6: Run the focused API tests**

  Run: `pnpm --filter @dacn/api test -- src/student/study-plan-apply.dto.spec.ts src/student/study-plan-apply.service.spec.ts`

- [x] **Step 7: Regenerate and check OpenAPI contracts**

  Run: `pnpm contracts:generate` then `pnpm contracts:check`

- [x] **Step 8: Run the Apply concurrency integration test**

  Run: `pnpm test:integration`

### Task 2: Build the wide responsive preview editor and lesson display

**Files:**
- Modify: `apps/web/app/sinh-vien/muc-tieu-hoc-tap/study-plan-generation.tsx`
- Modify: `apps/web/app/sinh-vien/muc-tieu-hoc-tap/study-context-form.tsx`
- Modify: `apps/web/app/sinh-vien/muc-tieu-hoc-tap/study-plan-generation.test.tsx`
- Modify: `apps/web/app/sinh-vien/muc-tieu-hoc-tap/study-context.test.tsx`
- Modify: `apps/web/e2e/student-ai.spec.ts`

**Interfaces:**
- Consumes: Task 1's optional `goal` field in generated Apply contracts; existing `StudentLessonsResponseDto` from `GET /student/lessons`.
- Produces: `StudyPlanGeneration` calls `onPreviewOpenChange(open: boolean)` as preview opens, closes, rejects, and applies; the parent hides/restores the goal form based on that state.

- [x] **Step 1: Add failing preview editor tests**

  Extend `study-plan-generation.test.tsx` to provide lesson rows and assert the preview shows the correct linked lesson, exposes editable plan/task title, goal, duration, due date, and priority fields, and sends changed values in the Apply body. Add separate invalid-input cases for blank plan title, task title, and goal; zero/non-integer duration; empty/invalid priority; and a due date after the preview deadline. Each case must assert `aria-invalid`, `aria-describedby` references the visible field error, the preview stays open, and Apply is not sent. Ensure changed task title/goal selects the same lesson as backend match rules. For `textEditsAllowed: false`, assert every editor field is read-only and Apply sends only `planPreviewRef`.

- [x] **Step 2: Run the focused preview test and confirm it fails on missing fields and Apply payload**

  Run: `pnpm --filter @dacn/web test -- app/sinh-vien/muc-tieu-hoc-tap/study-plan-generation.test.tsx`

- [x] **Step 3: Add failing form visibility tests**

  Extend `study-context.test.tsx` to assert the **Tạo mục tiêu mới** form disappears after preview generation and returns after explicit close, reject, and successful Apply. Assert close and reject send no Apply request. Keep the current mocked navigation assertion.

- [x] **Step 4: Run the focused form test and confirm it fails because the form remains visible**

  Run: `pnpm --filter @dacn/web test -- app/sinh-vien/muc-tieu-hoc-tap/study-context.test.tsx`

- [x] **Step 5: Add a failing responsive and keyboard E2E test**

  Extend the existing Student plan-generation test to mock `GET /api/v1/student/lessons`, verify the form hides and returns after close/reject with no Apply request, edit all preview fields, capture the Apply body, and verify saved-plan navigation. Use a preview fixture with at least two tasks. At 1280px and 375px, assert no document-level horizontal overflow and use consecutive Tab presses to verify the complete order from Close → plan title → every task's title/goal/duration/due date/priority → Apply → Reject. At 375px, verify each card's controls remain visible and usable.

- [ ] **Step 6: Run the focused E2E test and confirm it fails on missing editor/form behavior**

  Run: `pnpm --filter @dacn/web test:e2e -- e2e/student-ai.spec.ts`

  Note: The pre-implementation run could not start because the configured API test port 3101 was already in use. The focused test and full spec were run after implementation on isolated ports 3211/3210 and passed.

  Follow-up regression: the non-UTC same-deadline-day scenario failed before the local-date fix, then passed after the fix. Final E2E also confirms the complete Tab order at both 1280px and 375px.

- [x] **Step 7: Implement preview state coordination and editable fields**

  Add the parent callback for preview-open state; remove the preview `max-w-3xl` constraint; render a full-width desktop table with labeled controls and a card layout on narrow screens. Keep Apply confirmation, error/pending states, rejection, and existing navigation. Validate non-empty titles/goals, positive integer minutes, enum priority, and valid due dates no later than the preview deadline before opening Apply confirmation.

- [x] **Step 8: Implement read-only linked lesson display and changed-value payload**

  Query existing published Student lessons only while a preview is active. Match each task using Topic ID plus current editable title/goal and the existing backend ranking/tie-break semantics. Show a loading/error/empty state as appropriate. Send only changed fields to `/student/study-plans/apply`; do not change `/student/study-plans/generate`.

- [x] **Step 9: Run the focused goal-page tests**

  Run: `pnpm --filter @dacn/web test -- app/sinh-vien/muc-tieu-hoc-tap/study-plan-generation.test.tsx app/sinh-vien/muc-tieu-hoc-tap/study-context.test.tsx`

### Task 3: Verify responsive behavior and the saved-plan flow

**Files:**
- None; verification only.

**Interfaces:**
- Consumes: Task 1's Apply contract and Task 2's editor/form state behavior.
- Produces: an E2E check for edited preview payload, responsive layout, form hide/restore, and navigation to the saved plan.

- [x] **Step 1: Verify the focused E2E test passes**

  Run: `pnpm --filter @dacn/web test:e2e -- e2e/student-ai.spec.ts`

- [x] **Step 2: Run required repository gates**

  Run: `pnpm verify:baseline`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm contracts:check`, `pnpm build`, `pnpm test:integration`, and `pnpm test:e2e`.

