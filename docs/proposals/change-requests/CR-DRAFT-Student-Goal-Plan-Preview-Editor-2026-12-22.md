# CR-DRAFT — Editable Student Study Plan Preview on the Learning Goals Page

**Status:** Approved by user in conversation on 2026-12-22; implementation authorized within this proposal's scope.  
**Created:** 2026-12-22  
**Related approved change:** `CR-DRAFT-Student-Goal-Plan-Flow-Relocation-2026-12-21.md` (user approved on 2026-12-21)

## 1. Summary

Extend the Student study-plan preview already located on **Mục tiêu & khả năng học** (`SCR-STU-003`) with a wider, directly editable task table. During an active preview, hide the **Tạo mục tiêu mới** form; restore it when the preview is closed, rejected, or applied. Keep Apply confirmation and Reject actions.

Allow editing the plan title and each task's title, goal/description, expected minutes, due date, and priority. Show the lesson linked to each task as read-only. Keep plan generation, prompt, model, generation API, and AI behavior unchanged.

## 2. Reason for Proposal

The active baseline and the implementation do not authorize editing `StudyTask.goal`: `BR-021` says it cannot be overwritten through preview, `API-STU-PLAN-002` omits it from `taskEdits`, and `UC-STU-005` says not to edit it. The requested wider table, linked-lesson column, and form visibility states also extend the frozen preview screen behavior. Approval is required before changing the API apply contract or these screen states.

The existing generation response contains Topic and task fields but no linked lesson. The existing Student lesson list and apply-time lesson matcher can provide the read-only lesson association without changing the plan-generation API.

## 3. Affected Baseline References

| Area | Reference | Impact |
|---|---|---|
| Requirements | `FR-STU-005`, `FR-STU-006` in `SRS_v1.6_baseline_final.md` | Expand preview editing to include task goal/description while preserving validation and Student confirmation before persistence. |
| Use cases | `UC-STU-005`, `UC-STU-006` in `Use_Case_Specification_v1.2_baseline_rev1.md` | Permit editing task goal in preview and apply the edited value only after confirmation. |
| Business rules | `BR-021`; apply-time rules in `BR-005` | Add task goal to the editable-field whitelist and require apply-time validation. Keep all other protected fields protected. |
| API | `API-STU-PLAN-002` in `API_Specification_v1.5_baseline_final.md` | Add optional `goal` to each `taskEdits[]` item; validate, normalize, persist, and include it in idempotency fingerprinting. No change to `API-STU-PLAN-001`. |
| Screens | `SCR-STU-003` and `SCR-STU-005` in UI Sitemap and Wireframe | Extend the preview presentation and visibility states on the goal page under the previously approved relocation; keep current Apply/Reject flow. |
| AI | `STUDENT_STUDY_PLAN_GENERATION`, `API-STU-PLAN-001`, AI Contract v1.0 | No prompt, model, AI task, generation request/response, or AI logic change. |

## 4. Current Behavior

1. The goal page shows the goal form and, when context is available, the plan-generation block. A preview is rendered below that block.
2. The preview is constrained to `max-w-3xl` and uses a task list. The plan title and task title are editable when `textEditsAllowed` permits text edits; goal, duration, due date, and priority are displayed as read-only text in the current UI.
3. The form titled **Tạo mục tiêu mới** stays visible while a plan preview is active.
4. `POST /student/study-plans/apply` accepts plan title and task title, expected minutes, due date, and priority. It does not accept task goal. Backend apply-time validation and idempotent replay are already implemented.
5. The generation preview includes Topic but not a linked lesson. During Apply, the backend selects a published lesson using the task title/goal and lesson title/description.

## 5. Proposed Behavior

1. Once a plan preview is active, hide the **Tạo mục tiêu mới** form. Restore it after the preview is explicitly closed, rejected, or successfully applied. Closing or rejecting a preview must not create a StudyPlan or StudyTask.
2. Expand the preview to the available page width. On desktop, show a directly editable table with plan title and columns for task title, goal/description, expected minutes, due date, priority, and linked lesson. Keep the linked lesson read-only. On narrow screens, reflow the same labeled fields into task cards so the controls remain usable without page-level horizontal overflow.
3. Keep the existing Apply confirmation and Reject actions. Add a clearly labeled close action for dismissing the preview without applying it.
4. For previews where `textEditsAllowed` is true, send changed plan title and task fields to the existing Apply endpoint. Include `goal` only when changed. Keep the existing locked behavior when `textEditsAllowed` is false, including the CP-002 synthetic-preview restriction.
5. Use the existing authenticated `GET /student/lessons` result to display published lessons associated with each task, applying the same topic/title/goal matching semantics used by the backend Apply service. This is display-only and must not change the generation request/response or choose persisted lesson ownership on the client. Show a clear empty value when no matching published lesson exists.
6. Validate edited values in the UI for immediate feedback and retain backend authority: trimmed plan/task titles and goals must be non-empty; expected minutes must be a positive integer; due dates must be valid and no later than the preview deadline; priority must be one of `LOW`, `MEDIUM`, or `HIGH`. Preserve backend apply-time checks, including that due dates are not earlier than Apply time.
7. Extend `API-STU-PLAN-002` apply validation to accept and validate the optional task goal, preserve omitted values, save the edited goal, and include it in normalized replay fingerprints. Keep existing authorization, transaction, stale-preview, and CP-002 restrictions.

## 6. Acceptance Criteria

- The goal creation form is hidden while the plan preview is open and returns after close, reject, or apply success.
- The preview uses the available desktop width and presents editable plan title and task title, goal, expected minutes, due date, and priority.
- Each task shows its linked lesson read-only, or a clear empty state when there is no matching published lesson.
- Keyboard users can reach and edit all controls; labels and inline validation errors identify the affected fields.
- Confirming Apply sends all changed supported values, including task goal, to the existing Apply endpoint. Validation errors leave the preview and edits available for correction.
- Reject and close do not persist a plan or task. Apply still requires the existing confirmation and successful backend validation.
- Previews with `textEditsAllowed: false` remain non-editable and do not permit text changes through the API.
- Plan generation request/response, prompt, model, runtime contract, task eligibility, and AI behavior remain unchanged.
- No database migration is needed; edited `StudyTask.goal` uses the existing field.

## 7. Implementation Impact

- Update the goal-page form and preview components to coordinate preview visibility, close/reject/apply completion, and the editor layout.
- Add/update frontend tests for form hide/restore states, editing all supported fields, linked lesson rendering, validation, Apply payload, locked previews, and preserved confirmation/error states.
- Extend `StudyPlanTaskEditDto`, backend apply normalization/validation, synthetic-text-edit checks, and API/service tests for optional goal edits and replay behavior.
- Use the existing Student lessons endpoint for display-only lesson data; do not modify the plan generation endpoint or AI path.
- Run the relevant frontend/API tests and repository quality gates after approval. Do not claim live AI inference was tested by these UI/API changes.

## 8. Compatibility and Risk

Existing Apply clients remain compatible because `goal` is optional and omitted values keep the preview value. New clients can send edited goals only when text edits are allowed. Backend validation remains authoritative. The principal risk is a mismatch between the display-only lesson match and the persisted lesson match; tests must keep both matching semantics aligned.

## 9. Approval Record

| Reviewer | Decision | Date | Notes |
|---|---|---|---|
| User | Approved in conversation | 2026-12-22 | Keep generation API, prompt, model, and AI logic unchanged; add optional task goal only to Apply. |
