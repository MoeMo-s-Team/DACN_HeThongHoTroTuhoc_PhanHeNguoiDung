# Student AI Progress Context Implementation Plan

> **For agentic workers:** Tests are intentionally omitted and will not be run per the user's explicit demo-first instruction.

**Goal:** Include current StudyPlan progress in Student learning analysis when available, and show that context on the analysis screen.

**Architecture:** NestJS remains authoritative and reads progress through `StudentDashboardService`; the AI Runtime receives only contract fields. The web page displays progress from the existing student progress endpoint while the analysis endpoint continues to accept only optional `goal`. The runtime prompt and its version remain unchanged in this bounded pass.

**Tech Stack:** NestJS, TypeScript, FastAPI task registry, Next.js, TanStack Query.

**Spec:** `docs/baseline/SRS_v1.6_baseline_final.md` (FR-STU-004), `docs/baseline/API_Specification_v1.5_baseline_final.md` (API-STU-ANALYSIS-001), `docs/baseline/Wireframe_Screen_Specification_v1.1_baseline_final.md` (SCR-STU-004), `docs/baseline/AI_Contract_v1.0_baseline_final.md` (STUDENT_LEARNING_ANALYSIS input).

## Global Constraints

- Keep `POST /api/v1/student/ai/learning-analysis` request and response semantics unchanged.
- Backend remains authoritative for progress metrics and eligibility; AI may only produce commentary and suggestions.
- Missing plan/progress is represented as `null`; it is not an AI failure or `INSUFFICIENT_DATA` condition.
- Do not add or run tests in this task, per user direction.

## Review Focus

- Progress is `null` without a current plan and is still a valid AI input.
- All numeric progress values are read from backend-calculated metrics.
- Existing assessment minimum-data and structured-output validation remain unchanged.
- UI distinguishes system progress metrics from AI-generated commentary.
- The AI prompt does not invite invented progress claims.

## Files

- Modify `apps/api/src/student/student-learning-analysis.service.ts` to include backend-calculated progress in the AI input.
- Modify `apps/web/app/sinh-vien/phan-tich-ai/learning-analysis.tsx` to fetch and display current progress context.

## Implementation

### Task 1: Pass authoritative progress context through Student AI analysis

**Files:** `apps/api/src/student/student-learning-analysis.service.ts`, `apps/web/app/sinh-vien/phan-tich-ai/learning-analysis.tsx`

- [x] Call the existing `StudentDashboardService.getProgress(user)` after the existing assessment minimum-data check.
- [x] Map `metrics` to the AI Contract progress fields and pass `null` when no current plan exists.
- [x] Fetch `/student/progress` on the analysis page and render backend metrics under the system-data section; show a no-plan state only when the request succeeds with no current plan.
- [x] Show progress-fetch failures separately and keep the AI analysis button available, while explaining that the server-side read may also fail.
- [x] Preserve the existing goal draft, analysis response, loading, and error behavior.
- [x] Do not run tests in this demo-first pass.

**Known unverified consequence:** `apps/api/src/student/student-learning-analysis.service.spec.ts` currently asserts that `getProgress` is never called. That assertion will no longer match the required FR-STU-004 input behavior. It is intentionally left untouched and unrun per the user's instruction to skip testing; no passing status will be claimed.

**Known demo limitation:** The existing Student runtime prompt still emphasizes assessment context, so it may not make use of the additional progress fields in its commentary. Changing prompt wording requires a coordinated prompt-version/manifest update and is deferred to avoid disturbing the user's in-progress runtime manifests.
