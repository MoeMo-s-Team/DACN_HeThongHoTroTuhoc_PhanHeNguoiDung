# Implementation Plan — Teacher Current StudyPlan Task Visibility

## Outcome and boundaries

On the existing Teacher student detail screen, display every task in that student's current StudyPlan, grouped by Course and Topic and separated into **Chưa hoàn thành** and **Đã hoàn thành** columns. Incomplete overdue tasks must be visibly marked. Keep the endpoint read-only, preserve class ownership authorization and all existing metrics, and leave Teacher AI inference inputs unchanged.

User-approved proposal: `docs/proposals/change-requests/CP-006-teacher-current-plan-task-visibility.md`.

## Traceability

- `UC-TEA-002`, `FR-TEA-002`
- `BR-027`, `OD-39` (current StudyPlan scope and completion calculation)
- `API-TEA-STUDENT-002`
- `SCR-TEA-004`
- AI boundary: `FR-TEA-005`, `API-TEA-ANALYSIS-001`, `AI-REQ-013` remain unchanged.

## Repository findings

- `StudyTask` relates to `Topic`; `Topic` relates to `Course`.
- `TeacherService.getStudentDetail` already loads the current plan and its task records for CP-005. Extend that query to select task ID/status and Course/Topic IDs and names; calculate `isOverdue` on the backend using the existing `calculateProgress` overdue set.
- The existing teacher detail API is `API-TEA-STUDENT-002`; shared OpenAPI and TypeScript types are generated from Nest Swagger DTOs.
- The web detail component currently displays CP-005 task counts and overdue-only details. Keep CP-005 fields for compatibility and use the complete task list for the new grouped columns.
- `.codegraph/` is not initialized; source search/read is used for this task.
- The workspace contains unrelated in-progress Teacher AI and UI changes. Preserve them and limit edits to CP-006 files/fields.

## Steps

1. **Record proposal and confirm plan scope.** Add CP-006, approved by the user's explicit request. Keep `docs/baseline/` untouched. Plan review must approve this file before code changes.
2. **Extend backend response.** Add a typed `studyPlanTasks` response DTO and add `id`, `status`, `topic.id/name`, and `topic.course.id/name` to the current-plan query. Reuse `calculateProgress` to set `isOverdue`; archived plans remain excluded. Return an empty list without a current plan. Align the existing service mock with the selected task fields without adding a new test case.
3. **Update API contracts.** Generate OpenAPI with the repository `openapi:generate` script, then regenerate `packages/contracts/src/generated/openapi.ts`. Preserve existing CP-005 and Teacher AI contract changes.
4. **Render grouped two-column UI.** Group by Course ID and then Topic ID while displaying their names. Sort groups by Vietnamese locale name with ID as a tie-breaker; sort tasks by due date, title, then task ID. Split into TODO/COMPLETED columns, show title and due date, and mark overdue TODO tasks only in the incomplete column. Keep the CP-005 `overdueTasks` response field for API compatibility, but replace the separate overdue list on screen to avoid duplicate task rows. Stack columns responsively and preserve the no-plan/empty-plan states and read-only presentation.
5. **Manual handoff.** Do not add or run automated tests or typecheck; the user will test the implemented behavior. Report files changed, AI boundary, commands intentionally skipped, and any limitation.

## Review gate — self-review before execution

- Proposal matches user's requested data and two task columns.
- API shape adds task records without removing CP-005 fields or changing route/permissions; grouping uses IDs rather than assuming names are unique.
- The UI renders each task once; overdue status is marked in the incomplete column while the legacy overdue response field remains for compatibility.
- Backend is the source of status/overdue truth; frontend only groups and renders.
- Only tasks from the current plan are exposed; archived tasks remain excluded.
- No task mutation, database migration, AI prompt/input/snapshot change, or frozen-baseline edit is included.
- Existing unrelated workspace edits are not reverted.

## Verification and acceptance

The user will manually inspect a student with mixed TODO/COMPLETED tasks, tasks across multiple Courses/Topics, at least one overdue TODO task, a current plan with no tasks, and no current plan. Automated tests are not added or run, and typecheck is not run, because the user will test the implementation. OpenAPI generation is contract maintenance, not test execution.

## Plan Review Gate

**Verdict:** Approved  
**Review:** Fresh read-only reviewer, 2026-12-15  
**Resolution:** Group by Course/Topic IDs with stable ordering; render overdue tasks once in the incomplete column while retaining the existing API field for compatibility.
