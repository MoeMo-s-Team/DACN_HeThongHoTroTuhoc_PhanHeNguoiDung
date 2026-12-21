# CP-005 — Teacher Student Task Metric Transparency

**Status:** APPROVED  
**Created:** 2026-12-15  
**Author:** Codex  
**Trigger:** User request to show completed/total task counts and identify overdue tasks on the Teacher student detail screen.

## 1. Summary

Extend the read-only Teacher student detail screen and `API-TEA-STUDENT-002` response to expose the current StudyPlan's completed task count, total task count, and overdue task details (task title, course name, topic name, and due date). Keep existing metric definitions and permissions unchanged.

## 2. Reason for Proposal

- [x] Requested behavior does not exist in the baseline.
- [x] API/UI behavior needs to change.

The current screen shows `completionRate` and `overdueTaskCount` without exposing the denominator or the overdue task records. The user cannot verify how the rate was derived or identify which tasks are overdue.

## 3. Affected Baseline

| Type | Reference | Current meaning |
|---|---|---|
| Use Case | `UC-TEA-002` | Teacher views read-only student learning information for a student in a class they teach. |
| Requirement | `FR-TEA-002` | Student list and detail expose score and progress metrics; detail is read-only. |
| Business Rule | `BR-027`, `OD-39` | Completion rate uses completed tasks divided by all tasks in the current StudyPlan; archived plans are excluded. |
| API | `API-TEA-STUDENT-002` / `GET /api/v1/teacher/classes/{classId}/students/{studentId}` | Returns assessment results and aggregate student metrics only. |
| Screen | `SCR-TEA-004` / `/giao-vien/lop-hoc/[classId]/sinh-vien/[studentId]` | Shows aggregate metrics and latest scores by topic in read-only mode. |
| AI | `FR-TEA-005`, `API-TEA-ANALYSIS-001`, `AI-REQ-013` | Class analysis uses class-level dashboard metrics and validated AI output. No change is proposed to this flow. |

## 4. Current Baseline Behavior

`SCR-TEA-004` shows `completionRate`, `overdueTaskCount`, `actualProgress`, and `expectedProgress`, plus latest scores by topic. It does not show completed/total task counts or individual task details. `API-TEA-STUDENT-002` returns these aggregate metrics but no task records. The Teacher has read-only access and cannot edit the StudyPlan or its tasks.

## 5. Proposed Behavior

On the existing read-only student detail screen:

- Show **Completed tasks: X / Y**, where `X` is the number of `COMPLETED` tasks and `Y` is the total number of tasks in the student's current StudyPlan.
- Show an **Overdue tasks** list with each overdue task's title, course name, topic name, and due date. A `StudyTask` belongs to a `Topic`, and each `Topic` belongs to a `Course`. A task is overdue under the existing rule: status `TODO` and `dueDate < now`.
- Keep the existing completion percentage and overdue count, calculated from the same current plan and rules.
- If the student has no current plan, show task counts and overdue list as unavailable/empty consistently with the existing `N/A` completion-rate behavior. If the current plan has no tasks, show `0 / 0` and `0%`.
- Keep the screen read-only. Do not expose archived-plan tasks or add task mutation controls.

Proposed API additions to `API-TEA-STUDENT-002`:

```json
{
  "metrics": {
    "completedTaskCount": 2,
    "totalTaskCount": 4,
    "overdueTaskCount": 2
  },
  "overdueTasks": [
    {
      "title": "Review database keys",
      "courseName": "Computer Science Foundations",
      "topicName": "Databases",
      "dueDate": "2026-12-10T12:00:00.000Z"
    }
  ]
}
```

The sample is illustrative. Existing response fields remain unchanged; `dueDate` uses the API's ISO 8601 UTC timestamp convention.

## 6. Why Existing Baseline Cannot Satisfy the Request

The current API contract returns only aggregates, so the frontend cannot infer the number of tasks from a rounded percentage or identify overdue task titles, course/topic names, or dates. Showing these details requires additional API response fields and observable UI content; it cannot be completed as a frontend-only implementation without inventing data.

## 7. Impact Analysis

### Requirements / Use Cases

- Revise `FR-TEA-002` acceptance criteria to include task count breakdown and overdue task details on the existing student detail screen.
- `UC-TEA-002` stays read-only and retains its existing class ownership check.

### Business Rules

- No change to completion, current-plan, overdue, or rounding rules (`BR-027`, `OD-39`, `OD-35`).
- Archived plans remain excluded. Existing `TODO` and due-date semantics remain authoritative.

### API

- Extend `API-TEA-STUDENT-002` response with completed/total counts and overdue task title/course/topic/due-date records.
- Preserve route, method, authorization, existing fields, and error semantics.

### UI / Wireframe

- Extend `SCR-TEA-004` with a completed/total count and a read-only overdue task list labeled by course and topic.
- Preserve responsive layout, loading/error behavior, and no-edit affordance.

### Database

- No schema or migration change. The existing current StudyPlan and StudyTask records provide the required data.

### AI

- **No AI behavior or inference-input change is proposed.** The student detail endpoint is separate from the class analysis call. `TeacherAnalysisService` continues to build its AI input from the class dashboard snapshot; task titles, due dates, and per-student task counts are not added to that snapshot or saved analysis history.
- Existing class-level `classCompletionRate`, `overdueTaskCount`, attention reasons, and AI validation remain unchanged.

### Tests

- Add backend/API coverage for completed/total counts, overdue task filtering, no current plan, empty current plan, and class ownership enforcement.
- Add UI coverage for the summary, overdue list, empty state, and read-only behavior.
- Verify class AI input and saved analysis snapshots remain unchanged.

### Existing Documentation

- Revise SRS `FR-TEA-002`, API Specification `API-TEA-STUDENT-002`, and Wireframe `SCR-TEA-004` only after proposal approval and baseline governance review.

## 8. Risks

If approved:

- Showing task titles and due dates increases the detail exposed to the assigned Teacher; existing class ownership authorization must remain enforced before returning records.
- Keep the list limited to overdue tasks in the current plan to avoid exposing archived-plan history or expanding scope.

If not approved:

- Teachers continue to see aggregate completion and overdue metrics without the task-level evidence needed to verify them.

## 9. Proposed Downstream Updates

- [x] SRS (`FR-TEA-002`)
- [ ] Business Rules (calculation rules remain unchanged)
- [ ] Use Case Diagram
- [ ] Use Case Specification
- [ ] Activity Diagram
- [x] API Specification (`API-TEA-STUDENT-002`)
- [ ] UI Sitemap
- [x] Wireframe Specification (`SCR-TEA-004`)
- [ ] Architecture
- [ ] AI Contract
- [ ] Database Design
- [x] Test artifacts
- [ ] Other: OpenAPI contract/generated types, if required by repository workflow

## 10. Implementation Hold

**Affected implementation status:** APPROVED FOR IMPLEMENTATION

The requesting user explicitly authorized implementation of CP-005 on 2026-12-15. Frozen baseline files remain read-only; this proposal records the approved implementation scope and does not revise the published baseline.

## 11. Decision

**Decision:** APPROVED  
**Reviewer:** Requesting user (conversation approval)  
**Decision Date:** 2026-12-15  
**Notes:** User requested implementation of CP-005, then requested that overdue tasks also identify their Course and Topic. No frozen baseline files are modified by this implementation.
