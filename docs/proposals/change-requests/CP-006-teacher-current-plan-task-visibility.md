# CP-006 — Teacher Current StudyPlan Task Visibility

**Status:** APPROVED  
**Created:** 2026-12-15  
**Author:** Codex  
**Trigger:** User request to let Teachers inspect all current-plan tasks grouped by course/topic and separated by completion status.

## 1. Summary

Extend the read-only Teacher student detail response and screen to show every task in the student's current StudyPlan. Group tasks by Course and Topic, with separate columns for incomplete (`TODO`) and completed (`COMPLETED`) tasks. Mark overdue incomplete tasks using the existing rule.

## 2. Reason for Proposal

- [x] Requested behavior does not exist in the baseline.
- [x] API/UI behavior needs to change.

The current baseline exposes progress metrics and latest assessment results, but does not let a Teacher inspect the tasks behind those metrics.

## 3. Affected Baseline

| Type | Reference | Current meaning |
|---|---|---|
| Use Case | `UC-TEA-002` | Teacher views read-only learning information for a student in a class they teach. |
| Requirement | `FR-TEA-002` | Teacher views student assessment and progress metrics; the detail screen is read-only. |
| Business Rule | `BR-027`, `OD-39` | Completion/progress metrics use only the current StudyPlan; archived plans are excluded. |
| API | `API-TEA-STUDENT-002` / `GET /api/v1/teacher/classes/{classId}/students/{studentId}` | Returns assessment results and metrics; CP-005 adds counts and overdue-task details. |
| Screen | `SCR-TEA-004` / `/giao-vien/lop-hoc/[classId]/sinh-vien/[studentId]` | Shows student metrics and latest scores in read-only mode. |
| AI | `FR-TEA-005`, `API-TEA-ANALYSIS-001`, `AI-REQ-013` | Class AI analysis uses class-level metrics; no change is proposed. |

## 4. Current Baseline Behavior

`SCR-TEA-004` shows aggregate progress metrics and latest assessment scores. It does not show all tasks in the current StudyPlan. The API response does not expose a complete per-student task list. Teacher access is read-only and constrained to students in classes assigned to that Teacher.

## 5. Proposed Behavior

- Show all tasks from the student's current StudyPlan, grouped hierarchically by Course and Topic.
- Render two responsive columns: **Chưa hoàn thành** (`TODO`) and **Đã hoàn thành** (`COMPLETED`). Stack the columns on narrow screens.
- Each task entry shows its title, Course, Topic, and due date. Mark an incomplete task as overdue iff `status = TODO` and `dueDate < now`.
- Keep completed/total counts, completion rate, overdue count, and the CP-005 `overdueTasks` API field. In the UI, show each task once in the appropriate column and mark overdue tasks in **Chưa hoàn thành** instead of rendering a separate overdue list.
- Do not include tasks from `ARCHIVED` plans. If no current plan exists, show the existing no-plan state; if a current plan has no tasks, show empty columns and zero counts.
- Keep all task information read-only. Do not add task mutations or changes to student plans.

Proposed additive API field on `API-TEA-STUDENT-002`:

```json
{
  "studyPlanTasks": [
    {
      "id": "task_1",
      "title": "Review database joins",
      "courseId": "course_1",
      "courseName": "Computer Science Foundations",
      "topicId": "topic_1",
      "topicName": "Databases",
      "dueDate": "2026-12-10T12:00:00.000Z",
      "status": "TODO",
      "isOverdue": true
    }
  ]
}
```

The response is empty when no current plan exists. Existing fields and route/error/authorization semantics remain unchanged.

## 6. Why Existing Baseline Cannot Satisfy the Request

The current API response contains only aggregate counts and does not include all task status/course/topic records. The UI cannot reconstruct those records from percentages or the overdue-only subset. This requires an additive response contract and a new read-only section on the existing screen.

## 7. Impact Analysis

### Requirements / Use Cases

- Revise `FR-TEA-002` and `UC-TEA-002` detail acceptance criteria to expose current-plan tasks while preserving read-only access and class ownership checks.

### Business Rules

- No calculation changes. Current-plan selection, completion rate, overdue semantics, and archived-plan exclusion remain unchanged.

### API

- Add `studyPlanTasks` with task ID, title, Course and Topic names, UTC due date, status, and server-calculated overdue flag to `API-TEA-STUDENT-002`.
- Include opaque Course and Topic IDs so names that happen to match are not merged when grouping.
- Keep all existing API fields, endpoint, authorization, and error behavior.

### UI / Wireframe

- Extend `SCR-TEA-004` with two responsive task columns, grouped by Course and Topic. Render overdue markers within the incomplete column; do not render the same tasks in a separate second list.
- Keep tasks read-only and preserve existing score/progress sections.

### Database

- No migration. Existing `StudyTask → Topic → Course` relations are sufficient.

### AI

- No AI input, prompt, output, or saved-report snapshot changes. The new task field is confined to `API-TEA-STUDENT-002` and `SCR-TEA-004`.

### Tests

- User will perform manual testing. No tests are to be run during this implementation.

### Existing Documentation

- Revise SRS `FR-TEA-002`, API Specification `API-TEA-STUDENT-002`, and Wireframe `SCR-TEA-004` only through approved baseline governance. Frozen baseline files remain read-only in this task.

## 8. Risks

If approved:

- Task records and titles become visible to the assigned Teacher; existing class ownership checks must remain enforced.
- Preserve clear empty/no-plan states and avoid mixing archived-plan tasks with current progress metrics.

If not approved:

- Teachers continue to see aggregate progress without the task-level evidence needed to understand it.

## 9. Proposed Downstream Updates

- [x] SRS (`FR-TEA-002`)
- [ ] Business Rules (calculation rules unchanged)
- [ ] Use Case Diagram
- [ ] Use Case Specification
- [ ] Activity Diagram
- [x] API Specification (`API-TEA-STUDENT-002`)
- [ ] UI Sitemap
- [x] Wireframe Specification (`SCR-TEA-004`)
- [ ] Architecture
- [ ] AI Contract
- [ ] Database Design
- [ ] Test artifacts (user will test manually)
- [ ] Other: OpenAPI contract/generated types

## 10. Implementation Decision

**Affected implementation status:** APPROVED FOR IMPLEMENTATION

The requesting user authorized this behavior and requested a plan followed by implementation on 2026-12-15. Frozen baseline files remain read-only; this proposal records the approved implementation scope and does not revise the published baseline.

## 11. Decision

**Decision:** APPROVED  
**Reviewer:** Requesting user (conversation approval)  
**Decision Date:** 2026-12-15  
**Notes:** User confirmed the two columns are incomplete (overdue tasks marked) and completed tasks.
