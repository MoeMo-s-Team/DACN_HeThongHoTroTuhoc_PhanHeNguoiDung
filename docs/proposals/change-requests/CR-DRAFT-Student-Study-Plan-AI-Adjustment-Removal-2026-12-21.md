# CR Draft — Remove Student AI Study Plan Adjustment

**Status:** Approved by user in conversation on 2026-12-21; implementation authorized within this proposal's scope.  
**Created:** 2026-12-21  
**Trigger:** User request to remove “Điều chỉnh kế hoạch bằng AI” for Students.  
**Related approved change:** CP-011, which currently preserves the action on the current plan.

## 1. Summary

Remove the Student-facing AI study-plan adjustment flow and its dedicated NestJS application implementation. Keep the internal adjustment AI task and its schemas/runtime contract under CR-005 v1.0; no Student application endpoint will call that task. Keep the Student study-plan history list, expand/collapse details, task learning actions, and AI plan generation/application from the learning-goals page.

## 2. Reason for Proposal

- [x] Changes frozen Student behavior and screen actions.
- [x] Removes two public API operations.
- [x] Narrows the change to Student UI/API behavior and preserves CR-005's AI task contract.
- [x] Supersedes the AI-adjustment portion of approved CP-011.

## 3. Affected Baseline and Approved Change

| Type | Reference | Current meaning |
| --- | --- | --- |
| Use Case | `UC-STU-009` | Student requests an AI proposal to adjust TODO tasks and accepts/rejects it. |
| Requirement | `FR-STU-009` | Student can use AI to adjust an eligible current plan. |
| Business Rules | `BR-006`, `BR-028`, `BR-035`, `BR-036`; `OD-40` | Confirmation, task-field limits, eligibility, and deadline constraints for adjustments. |
| API | `API-STU-ADJUST-001/002` | Generate and apply study-plan adjustments. |
| Screen | `SCR-STU-008` | Student AI adjustment page and states. |
| Screen | `SCR-STU-005` | CP-011 adds an adjustment action to the current plan's expanded details. |
| Screen | `SCR-STU-007` | Progress slow-warning currently links to `SCR-STU-008`; preserve progress metrics and warning. |
| AI Contract | `STUDENT_STUDY_PLAN_ADJUSTMENT`; CR-005 v1.0 §5 | The internal adjustment task remains part of the six-key contract and 15-schema Release 1 pack. |
| Related proposal | CP-011 §5, §7 | Approved history list currently retains the adjustment action for the current plan. |

## 4. Current Behavior

The expanded current-plan details expose a link to the adjustment page, and the Progress slow-warning has another entry link. That page generates a preview and applies accepted changes through two authenticated Student endpoints. NestJS and the AI runtime have a dedicated adjustment service/task, validation schemas, tests, and benchmark fixtures. Archived plans show a disabled adjustment action.

## 5. Proposed Behavior

1. Remove adjustment entry actions from plan details and the Progress slow-warning; delete the adjustment page, dialog/preview UI, local state, handlers, and UI tests. Keep the Progress page's metrics and slow-progress warning.
2. Remove `POST /api/v1/student/study-plan-adjustments/generate` and `/apply`, their controller/service/DTOs, and generated contract entries. The removed routes will no longer be available.
3. Preserve `STUDENT_STUDY_PLAN_ADJUSTMENT`, its schemas, runtime registry, validators, contract tests, benchmark fixtures, and the six-key/15-schema Release 1 contract unchanged under CR-005 v1.0. No Student application code will call this internal task after the Student API service is removed.
4. Keep shared auth/API client, AI gateway, AI output validation, AI capacity helpers, temporary-context infrastructure, plan listing/expansion, task completion/learning flows, and `STUDENT_STUDY_PLAN_GENERATION` unchanged.
5. Keep the existing `ContextType.STUDY_PLAN_ADJUSTMENT` database enum value and historical migration unchanged. Do not delete existing temporary-context rows or study/task data as part of this change.
6. Keep the study-plan generation and apply endpoints and the goal-page flow, including preview, confirmation, error/loading behavior, cache refresh, and navigation to the plan page.

## 6. Acceptance Criteria

- No Student screen exposes an adjustment action or link, including plan details and the Progress slow-warning.
- Progress metrics and the backend-provided slow-progress warning remain visible as before.
- The adjustment page and its dedicated UI tests no longer exist.
- The API no longer registers either adjustment route or their adjustment-only service/DTOs.
- No Student application service invokes `STUDENT_STUDY_PLAN_ADJUSTMENT`; the internal runtime task remains registered as required by CR-005 v1.0.
- The AI runtime contract remains at six task keys and 15 Release 1 schemas; no AI contract/schema-pack change is made.
- No existing plan, task, progress, or temporary-context data is deleted or rewritten.
- Plan list and expand/collapse continue to work.
- The learning-goals flow can generate and apply a new plan and navigate to its displayed plan using a mocked AI/API response; live AI availability is not required for this check.

## 7. Impact Analysis

### Requirements / Use Cases

- `UC-STU-009` and `FR-STU-009` become out of scope for the Student MVP under this change.
- Keep `UC-STU-005` and `FR-STU-005` plan generation/application behavior.
- Keep progress and task learning behavior under `UC-STU-008`, `FR-STU-008`, and associated task requirements.
- Keep CP-011's all-plan list, actual status display, empty state, and single-open-row behavior; supersede only its current-plan adjustment action and associated tests.

### API and Contracts

- Remove `API-STU-ADJUST-001/002` from the implemented contract representation and generated OpenAPI artifacts.
- Preserve the plan generation and apply APIs and their DTOs. Check DTO/service references before deleting any types.
- This is a breaking API removal for any external consumer of the two adjustment routes; those consumers must stop calling them.

### UI

- Remove the link/button and related accessible labels from the expanded plan details.
- Remove the adjustment CTA from the slow-progress warning on `SCR-STU-007`, while retaining the warning and its metrics.
- Remove the Student adjustment route and page-only processing, error, preview, confirmation, and mutation state.
- Preserve plan row expansion, status, details, and other learning actions at `SCR-STU-005`.
- Keep the learning-goals generation UI and its navigate-to-plan behavior.

### AI and Shared Infrastructure

- Preserve the dedicated internal Student adjustment task wiring and exclusive schemas/contract fixtures under CR-005 v1.0; only remove the NestJS Student application service that invoked it.
- Do not change AI Gateway, request logging/validation, runtime transport, task registry, plan-generation task, or other AI workflows.

### Persistence

- No schema migration or data cleanup is proposed. The existing enum value and historical migration stay to preserve database compatibility and any retained temporary-context records.

### Tests and Verification

- Remove/update adjustment-only UI/API and concurrency tests. Keep AI runtime contract and benchmark tests/fixtures because the internal task remains part of CR-005 v1.0.
- Run baseline verification, lint, typecheck, unit tests, integration tests where available, contract check, build, and the targeted Student flow E2E.
- Use mocked API/AI responses for plan creation; do not claim a live AI runtime check if the runtime is unavailable.

## 8. Risks

- Clients calling the two removed endpoints will fail after rollout; this is an intentional breaking change requested by the user.
- The frozen SRS, Use Case, API, Wireframe, and AI Contract still describe adjustment. This proposal must be approved before implementation; those frozen baseline files remain read-only.
- The internal adjustment task and database enum remain by contract, but the Student application has no route or service that invokes the task.

## 9. Decision

**Decision:** APPROVED FOR IMPLEMENTATION.  
**Approver:** User.  
**Decision date:** 2026-12-21.  
**Scope clarification:** On 2026-12-21 the user selected option 1: remove Student UI/API/application code while retaining the internal AI task and its contract under CR-005 v1.0. The Progress CTA is also removed because it is a second entry point to the same Student flow; progress metrics and warnings stay.  
**Implementation status:** Approved within the clarified scope above; frozen baseline files remain read-only.
