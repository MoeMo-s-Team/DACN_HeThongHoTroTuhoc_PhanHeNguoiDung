# Move Study Plan Generation to the Student Goal Screen Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Put the complete StudyPlan generation flow beside the current goal on the Student goal screen, keep the plan screen focused on current plan display, and navigate there after apply.

**Architecture:** `StudyContextForm` remains the owner of the current-plan query and validated temporary goal context. A focused generation component receives that context and owns preview/apply UI state; the plan route keeps its current-plan query and display only. No API or database behavior changes.

**Tech Stack:** Next.js 15, TypeScript, TanStack Query, React Hook Form, Tailwind CSS, Vitest + Testing Library, Playwright.

**Spec:** `docs/proposals/change-requests/CR-DRAFT-Student-Goal-Plan-Flow-Relocation-2026-12-21.md` (approved by user on 2026-12-21); active UI authority: `docs/baseline/Wireframe_Screen_Specification_v1.1_baseline_final.md` (`SCR-STU-003`, `SCR-STU-005`).

## Global Constraints

- Keep API routes, payloads, errors, authorization, validation, AI eligibility, and persistence unchanged.
- Goal validation remains temporary; do not create or persist a goal entity.
- Use the existing API client and `/api/v1` NestJS APIs; the browser must not call the AI runtime directly.
- Keep explicit student confirmation before applying the generated plan.
- Put the paired cards in equal columns at `md` and above; stack them below `md`.
- After successful apply, navigate to `/sinh-vien/ke-hoach-hoc-tap`; preserve its current-plan and task display.
- Use mocked API responses for the flow test; do not call a live AI runtime.

## Review Focus

- A just-validated goal must override stale current-plan context in both goal-screen cards, announce success, and be the exact context sent to generation; pin this in `study-context.test.tsx` and `study-plan-generation.test.tsx` in Task 1.
- A current goal loaded after reload must show the generation card; an expired current plan without a new draft must not enable generation; pin both states in `study-context.test.tsx` and `study-plan-generation.test.tsx` in Task 1.
- A failed generation request must show the API error and leave the button usable after pending ends; pin loading and error states in `study-plan-generation.test.tsx` in Task 1.
- Apply must remain behind explicit confirmation and navigate only after successful apply; pin confirmation and route change in `study-plan-generation.test.tsx` in Task 1 and `student-ai.spec.ts` in Task 2.
- The plan route must still show the applied plan and tasks without the generation block; pin this in `study-plan-handoff.test.tsx` and the Playwright flow in Task 2.

---

### Task 1: Keep validated context on the goal screen and move generation there

**Files:**
- Create: `apps/web/app/sinh-vien/muc-tieu-hoc-tap/study-plan-generation.tsx`
- Create: `apps/web/app/sinh-vien/muc-tieu-hoc-tap/study-plan-generation.test.tsx`
- Modify: `apps/web/app/sinh-vien/muc-tieu-hoc-tap/study-context-form.tsx`
- Modify: `apps/web/app/sinh-vien/muc-tieu-hoc-tap/study-context.test.tsx`

**Interfaces:**
- `StudyPlanGeneration` consumes `currentPlan: { goal: string; availableMinutesPerWeek: number; endDate: string } | null`, `draft: StudyContextDraft | null`, and `onApplied: () => void`.
- `StudyContextForm` keeps the existing current-plan query and validated-context API call; after a successful validation it stores the returned `StudyContextDraft`, updates local state, and stays on the route.
- `StudyPlanGeneration` reuses `StudyContextDraft`, `/student/study-plans/generate`, `/student/study-plans/apply`, and query key `['student', 'study-plan-current']`.

- [x] **Step 1: Write goal-screen tests for normalized context update and reload hydration**

Update `study-context.test.tsx` with `it('keeps normalized validated context on the goal page and uses it for generation')`: assert `router.push` is not called, `studyContextDraft` contains the normalized response, `role=status` announces `Mục tiêu đã được xác nhận.`, both cards show the new goal/values, and a generate request uses the normalized goal. Add `it('shows current goal and generation action after loading a current plan')` and `it('shows expired-plan guidance without a generate action until a fresh context exists')`.

- [x] **Step 2: Run the goal-screen tests and confirm the new assertions fail**

Run: `rtk pnpm --filter @dacn/web test -- app/sinh-vien/muc-tieu-hoc-tap/study-context.test.tsx`
Expected: the new in-place update assertions fail because the current form navigates after validation and has no generation block.

- [x] **Step 3: Write generation component tests for pending, error, preview, and apply navigation**

In `study-plan-generation.test.tsx`, move the existing preview/confirmation, CP-002 read-only preview, and expired-plan generation tests from `study-plan-handoff.test.tsx`, adapting them to the component props. Add `it('shows pending and API error states')` to assert the pending label/disabled state then the API error and re-enabled button. Add `it('applies only after confirmation and navigates after success')` to assert no apply before the confirmation dialog's **Lưu kế hoạch** action, then draft clearing and `router.push('/sinh-vien/ke-hoach-hoc-tap')`.

- [x] **Step 4: Run the generation component tests and confirm they fail**

Run: `rtk pnpm --filter @dacn/web test -- app/sinh-vien/muc-tieu-hoc-tap/study-plan-generation.test.tsx`
Expected: FAIL because `StudyPlanGeneration` does not exist.

- [x] **Step 5: Implement the goal screen state and paired responsive cards**

In `study-context-form.tsx`, load the temporary draft after mount, keep it in state, and replace the success navigation with an in-place state update after `setStudyContextDraft`. Announce the validated success with `role=status`. Render only the current-goal card and the generation card in `grid grid-cols-1 gap-6 md:grid-cols-2` when a current plan or validated draft exists. Prefer the validated draft over the current plan for both cards; while the draft is temporary, do not display the old plan title/status or its plan link as if it belonged to the draft. Keep the form below this row and preserve existing loading, validation, and error behavior.

- [x] **Step 6: Implement `StudyPlanGeneration` with the existing generation and apply behavior**

Move the generation request, preview editor, explicit apply confirmation, rejection, loading/error/success states, and edit handling into the new component. Use the passed draft first; otherwise use a current plan only while its deadline remains in the future. When the current plan is past deadline and no draft exists, show the existing expired-plan instruction without a generate button; the goal form remains directly below. Render the two cards as the only children in the equal-width grid row; render generation errors, preview, apply errors, and success feedback in a following full-width row (`md:col-span-2`), with the confirmation dialog fixed over the page. On successful apply, clear the stored draft, call `onApplied`, invalidate `['student', 'study-plan-current']`, then navigate to `/sinh-vien/ke-hoach-hoc-tap`. Do not change request/response shapes or bypass the confirmation dialog.

- [x] **Step 7: Run the focused goal and generation tests**

Run: `rtk pnpm --filter @dacn/web test -- app/sinh-vien/muc-tieu-hoc-tap/study-context.test.tsx app/sinh-vien/muc-tieu-hoc-tap/study-plan-generation.test.tsx`
Expected: PASS, including old-plan override, reload hydration, expired-plan handling, pending/error feedback, preview confirmation, and apply navigation.

### Task 2: Keep only current-plan display on the plan route and verify the browser flow

**Files:**
- Modify: `apps/web/app/sinh-vien/ke-hoach-hoc-tap/study-plan-handoff.tsx`
- Modify: `apps/web/app/sinh-vien/ke-hoach-hoc-tap/study-plan-handoff.test.tsx`
- Modify: `apps/web/e2e/student-ai.spec.ts`

**Interfaces:**
- `StudyPlanHandoff` continues to render current plan, tasks, adjustment navigation, and current-plan loading/error/retry states.
- The generation workflow and temporary-context API remain owned by Task 1's goal-screen component.
- The Playwright test intercepts validate/generate/apply/current API requests and does not call an AI runtime.

- [x] **Step 1: Add a failing current-plan-only assertion**

After Task 1 has moved equivalent generation coverage into `study-plan-generation.test.tsx`, remove the generation-specific preview, CP-002, and expired-plan tests from `study-plan-handoff.test.tsx`. Keep its current-plan adjustment-link test and add `it('shows the current plan and tasks without generation controls')`: provide a future-dated current-plan fixture and task; assert the plan title, goal, task, and adjustment link are visible and that neither generation button is rendered.

- [x] **Step 2: Run the plan display test and confirm it fails**

Run: `rtk pnpm --filter @dacn/web test -- app/sinh-vien/ke-hoach-hoc-tap/study-plan-handoff.test.tsx`
Expected: FAIL because the current component still renders the generation button when a draft or future-dated plan exists.

- [x] **Step 3: Remove generation UI from the plan route while preserving current-plan display**

Remove generation/preview/apply state and markup from `StudyPlanHandoff`; keep the current query, current-plan and task rendering, adjustment link, and loading/error/retry behavior. Do not add a new plan-page action or change API behavior.

- [x] **Step 4: Rewrite the Playwright generation flow to start from goal save and end at plan display**

In `student-ai.spec.ts`, replace the existing plan-route generation test with `test('StudyPlan Generation starts from goals and navigates to the saved plan after apply')`: log in, mock goal validation and plan generation/apply/current responses, submit a future-dated goal on `/sinh-vien/muc-tieu-hoc-tap`, assert both cards update without navigation, generate a preview, confirm apply, then assert navigation to `/sinh-vien/ke-hoach-hoc-tap` and the saved plan/task display. Assert the two-column computed layout at 1280px and one-column layout at 375px. All AI response data must come from the mocked HTTP route; the test must not call a live AI runtime.

- [x] **Step 5: Run focused unit and browser tests**

Run: `rtk pnpm --filter @dacn/web test -- app/sinh-vien/ke-hoach-hoc-tap/study-plan-handoff.test.tsx`
Expected: PASS with the current plan visible and no generation control.

Precondition: `TEST_DATABASE_URL` points to the isolated E2E database; do not print its value. If missing, report the browser test as BLOCKED.

Run: `rtk pnpm --filter @dacn/api test:e2e:prepare`

Run: `rtk bash -lc 'E2E_API_PORT=3201 E2E_WEB_PORT=3200 pnpm --filter @dacn/web test:e2e -- --grep "StudyPlan Generation"'`
Expected: PASS with the mocked goal → preview/apply → current plan browser flow; this test uses the isolated E2E database for login and does not use the live AI runtime.

- [x] **Step 6: Run repository verification gates**

Run: `rtk pnpm verify:baseline`
Expected: PASS; frozen baseline manifest unchanged.

Run: `rtk pnpm lint && rtk pnpm typecheck && rtk pnpm test && rtk pnpm build`
Expected: PASS for the repository. Report any blocked check and its reason without claiming it passed.

