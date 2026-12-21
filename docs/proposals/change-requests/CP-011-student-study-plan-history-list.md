# CP-011 — Student Study Plan History List

**Status:** Approved by user in conversation on 2026-12-21; implementation authorized within this proposal's scope.  
**Created:** 2026-12-21  
**Author:** Codex  
**Trigger:** User request to show all Student study plans as an expandable list on SCR-STU-005.

## 1. Summary

Replace the single current-plan display on the Student study-plan screen with a responsive list of all plans owned by the Student, including archived plans. Each row shows the plan title, weekly available study time, deadline, and actual status. A single row can be expanded at a time to show its goal and task details. Existing AI adjustment remains available for the current plan; archived plans stay read-only.

## 2. Reason for Proposal

- [x] Requested behavior does not exist in the baseline.
- [x] Existing baseline behavior needs to change.
- [x] API/UI behavior needs to change.

The active baseline and API expose only one current plan. The request asks the screen to expose every plan, including plans archived when a newer plan is applied. That changes observable history behavior and requires a new read API.

## 3. Affected Baseline

| Type | Reference | Current meaning |
| --- | --- | --- |
| Use Case | `UC-STU-005`, `UC-STU-006`, `UC-STU-009` | Generate/apply a plan; AI adjustment is available only through the current-plan flow. |
| Requirement | `FR-STU-005`, `FR-STU-006`, `FR-STU-007` | Generate/apply plans and manage tasks for the current plan. |
| Business Rule | `BR-024`, `BR-025` | At most one current plan; archived plans are read-only; task statuses remain `TODO`/`COMPLETED`. |
| API | `API-STU-PLAN-003`, `GET /api/v1/student/study-plans/current` | Returns one current plan and its tasks, or `{ plan: null, tasks: [] }`. |
| Screen | `SCR-STU-005`, `/sinh-vien/ke-hoach-hoc-tap` | Shows the current plan; does not specify an all-plan history list. |
| AI | `UC-STU-009`; `/api/v1/student/study-plan-adjustments/generate` and `/apply` | Adjustment works against an eligible current plan. |
| Architecture | N/A | No architecture change proposed. |

## 4. Current Baseline Behavior

`SCR-STU-005` displays the current plan and its tasks. `API-STU-PLAN-003` returns only a plan in `ACTIVE` or `COMPLETED` status. Under `BR-024`, applying a new plan archives the previous current plan, and archived plans are read-only. The current screen does not expose archived plans or a plan-history API.

## 5. Proposed Behavior

1. Add an authenticated `GET /api/v1/student/study-plans` endpoint that returns all plans owned by the authenticated Student, newest first, with each plan's task details. Keep `GET /student/study-plans/current` unchanged for existing callers.
2. On `SCR-STU-005`, show a desktop table with columns `Kế hoạch`, `Thời lượng`, `Hạn hoàn thành`, `Trạng thái`, and `Thao tác`. On narrow screens, present the same fields as stacked rows without horizontal scrolling.
3. Display `availableMinutesPerWeek` as `… phút/tuần`, `endDate` as the deadline, and map stored statuses to text: `ACTIVE` → `Kế hoạch đang thực hiện`, `COMPLETED` → `Kế hoạch đã hoàn thành`, `ARCHIVED` → `Kế hoạch đã lưu trữ`.
4. The action is an icon-only button with a visible tooltip on hover and keyboard focus. Its accessible name and expanded state follow the tooltip; the icon and tooltip switch between `Xem chi tiết` and `Thu gọn`. Only one plan may be expanded at a time.
5. Expanded details show the plan goal and each task's title, expected minutes, and actual task status. Keep the existing `Điều chỉnh kế hoạch bằng AI` action for the current plan. Show the same action disabled for archived plans to preserve their read-only status; do not enable adjustment on archived plans.
6. If the Student has no plans, show an empty state with a link to the learning goals page.

## 6. Why Existing Baseline Cannot Satisfy the Request

Changing only the frontend cannot show archived plans: the frozen endpoint intentionally returns one current plan and does not return archived records. Reinterpreting `/student/study-plans/current` as a list would break its documented response contract and existing callers. A separate list endpoint and a screen behavior update are required.

## 7. Impact Analysis

### Requirements / Use Cases

- Update the scope of `SCR-STU-005` to include browsing all owned plans and their stored statuses.
- Keep plan generation/application rules and the one-current-plan rule unchanged.
- Keep `UC-STU-009` scoped to the current eligible plan.

### Business Rules

- Preserve `BR-024`: at most one current plan, and archived plans remain read-only.
- Preserve `BR-025`: show each task's actual `TODO` or `COMPLETED` status.

### API

- Add a read-only list endpoint and response DTO containing plan summaries and task details.
- Enforce Student authentication and ownership in the backend.
- Leave the existing current-plan endpoint and adjustment request/response semantics unchanged.
- Update the API specification and generated contract only after approval.

### UI / Wireframe

- Revise the `SCR-STU-005` wireframe for responsive rows, status text, icon tooltip/focus behavior, one-open-at-a-time expansion, details, and the empty state.
- Preserve the current-plan AI adjustment route; archived plans remain read-only.

### Database

- No schema or data migration. Read existing `ACTIVE`, `COMPLETED`, and `ARCHIVED` records and their tasks.

### AI

- No runtime or prompt change. Live AI generation is not part of this proposal; adjustment routing and backend behavior remain unchanged.

### Tests

- Add API tests for ownership and all three plan statuses.
- Add frontend tests for list rendering, status labels, single-row expansion/collapse, keyboard tooltip/name and expanded state, mobile layout, empty state, and the current-plan adjustment action.
- Exercise the existing adjustment route with a mocked API/runtime; do not claim live AI verification while the runtime is unavailable.

### Existing Documentation

- Update SRS, Business Rules/Use Case documentation where required, API Specification, UI Sitemap, and Wireframe only after an approved change decision.

## 8. Risks

Risks if approved:

- Returning every plan and all task details may increase response size for Students with long histories.
- Showing archived plans introduces historical data to the Student screen, so ownership filtering must remain backend-enforced.

Risks if not approved:

- Students will continue to see only their current plan and cannot review archived plans from this screen.

## 9. Proposed Downstream Updates

- [x] SRS
- [x] Business Rules
- [x] Use Case Specification
- [ ] Use Case Diagram
- [ ] Activity Diagram
- [x] API Specification
- [x] UI Sitemap
- [x] Wireframe Specification
- [ ] Architecture
- [ ] AI Contract
- [ ] Database Design
- [x] Test artifacts
- [ ] Other

This list records likely impact only; this proposal does not modify those artifacts.

## 10. Implementation Hold

**Affected implementation status:** APPROVED FOR IMPLEMENTATION WITHIN CP-011 SCOPE

The user approved this proposal in conversation on 2026-12-21. Do not alter frozen baseline files as part of implementation.

## 11. Decision

**Decision:** APPROVED FOR IMPLEMENTATION

**Reviewer:** User  
**Decision Date:** 2026-12-21  
**Notes:** The user approved CP-011 and confirmed that archived plans remain read-only with the AI adjustment action disabled.
