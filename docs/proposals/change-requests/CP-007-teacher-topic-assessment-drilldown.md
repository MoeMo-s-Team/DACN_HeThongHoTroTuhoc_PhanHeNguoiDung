# CP-007 â€” Teacher Topic Assessment Drilldown

**Status:** APPROVED FOR IMPLEMENTATION
**Created:** 2026-12-15  
**Author:** Codex  
**Trigger:** User requested that Course, Topic, and task details expand only within the Teacher student detail screen's topic assessment section.

## 1. Summary

Change the approved CP-006 task visibility placement so the Teacher can expand Course â†’ Topic â†’ current StudyPlan task details within the existing `SCR-TEA-004` **Káº¿t quáº£ Ä‘Ã¡nh giÃ¡ theo chá»§ Ä‘á»** section. Move the per-task lists out of the separate **Tiáº¿n Ä‘á»™ nhiá»‡m vá»¥** section to avoid duplicates while preserving aggregate progress metrics and counts.

Add the Topic's Course brief to the assessment result items in `API-TEA-STUDENT-002`, so assessment-only topics can still appear under their Course when the current plan has no matching task.

This proposal does not add assignment instructions/body, task mutations, a new route/screen, or any AI behavior.

## 2. Reason for Proposal

- [x] Requested observable UI behavior differs from the approved CP-006 placement.
- [x] `API-TEA-STUDENT-002` needs an additive Course association for assessment topics.

The published baseline only specifies the latest assessment result by Topic, and the current assessment response contains no Course. Grouping every assessed Topic by Course cannot be done reliably from names or current-plan task rows alone. The user specifically requested that the Course/Topic/task drilldown live only in the assessment section.

## 3. Affected Baseline

| Type | Reference | Current meaning |
|---|---|---|
| Use Case | `UC-TEA-002` | Teacher reads student assessment/progress for a student in an assigned class. |
| Requirement | `FR-TEA-002` | Teacher views student details and metrics read-only. |
| Business Rule | `BR-027`, `OD-39` | Progress/task visibility uses the current StudyPlan; archived plans are excluded. Existing overdue semantics remain authoritative. |
| API | `API-TEA-STUDENT-002` / `GET /api/v1/teacher/classes/{classId}/students/{studentId}` | Returns latest assessment results and metrics; CP-005/CP-006 already propose task metrics and current-plan tasks. This proposal adds Course to assessment items. |
| Screen | `SCR-TEA-004` / `/giao-vien/lop-hoc/[classId]/sinh-vien/[studentId]` | Read-only student detail. CP-006 places tasks in a separate task section; this proposal moves task detail into the assessment section. |
| Prior approved proposal | `CP-006-teacher-current-plan-task-visibility.md` | Approved task visibility in a separate section. Preserve this record; CP-007 supersedes its placement decision only if approved. |
| AI | `FR-TEA-005`, `API-TEA-ANALYSIS-001`, `AI-REQ-013` | Teacher Class Analysis; no change proposed. |

## 4. Current Behavior

The frozen baseline's `SCR-TEA-004` shows latest assessment score/classification/evaluation date by Topic and read-only progress metrics. It does not define Course/Topic/task drilldown behavior.

CP-006 was separately approved to show current-plan task lists in a distinct task section. In the current implementation, `StudentAssessmentResultItemDto` contains Topic ID/name, score, classification, and evaluation date; `TeacherStudyPlanTaskDto` contains Course/Topic IDs and names, title, due date, status, and server-calculated overdue state. The assessment result itself does not carry Course.

## 5. Proposed Behavior

On the existing `SCR-TEA-004` screen, within **Káº¿t quáº£ Ä‘Ã¡nh giÃ¡ theo chá»§ Ä‘á»** only:

- Display a semantic expand/collapse control for each Course. Expanding a Course reveals its Topics.
- Display a semantic expand/collapse control for each Topic. Expanding a Topic reveals its latest assessment when available and matching current-plan tasks.
- Keep assessment score, classification, and `evaluatedAt` visible for topics with an assessment. For a task topic without an assessment, show a clear no-latest-assessment state.
- Display matching tasks under their Course and Topic. A collapsed task shows its title and `TODO`/`COMPLETED` status. Expanding it shows available metadata: Course, Topic, due date, status, and the backend-derived overdue state.
- An assessed Topic with no matching current-plan task remains visible and shows that it has no tasks in the current plan. If there is no current plan, keep assessments visible and show the no-current-plan state in the expanded Topic. An empty plan has no task rows.
- Build the hierarchy from the union of assessment Topics and current-plan task Topics, matching by opaque Course/Topic IDs, not names.
- Move the separate per-task list out of **Tiáº¿n Ä‘á»™ nhiá»‡m vá»¥** into this hierarchy to avoid duplicate task rows. Keep aggregate progress metrics and completed/total counts in their current summary area.
- Keep the screen read-only. Do not add edits, apply/complete actions, or task mutations. Do not add a route or Screen ID.
- Keep the UI keyboard accessible, announce expansion state, show visible focus, and reflow at narrow widths.

The task endpoint does not include task instructions/body. This proposal does not add that content.

Proposed additive assessment response item:

```json
{
  "topic": { "id": "topic_1", "name": "Databases" },
  "course": { "id": "course_1", "name": "Computer Science Foundations" },
  "score": 82,
  "classification": "GOOD",
  "evaluatedAt": "2026-12-10T12:00:00.000Z"
}
```

## 6. Why Existing Baseline Cannot Satisfy the Request

The frozen wireframe has no Course/Topic/task expansion interactions. The frozen API assessment item does not identify its Course, so a UI-only change cannot reliably group assessment-only topics by Course. This changes observable UI behavior and the public response contract; it requires proposal review and cannot be treated as a styling-only adjustment.

## 7. Impact Analysis

### Requirements / Use Cases

- Revise `FR-TEA-002` / `UC-TEA-002` detail behavior to include read-only Course/Topic/task drilldown inside the existing student detail screen.

### Business Rules

- No progress, completion, overdue, or current-plan calculation changes. Continue to use only the current plan under `BR-027` / `OD-39`.

### API

- Add a `course: {id, name}` brief to each assessment item in `API-TEA-STUDENT-002`.
- Preserve route, method, authorization, error behavior, all existing fields, timestamps, and current-plan task fields.

### UI / Wireframe

- Revise `SCR-TEA-004` so course/topic/task details are nested in **Káº¿t quáº£ Ä‘Ã¡nh giÃ¡ theo chá»§ Ä‘á»**.
- Remove the separate task rows from **Tiáº¿n Ä‘á»™ nhiá»‡m vá»¥** while retaining its aggregate metrics/counts.
- Preserve the existing loading/error states, readonly indicator, and ownership restrictions.

### Database

- No migration expected; Course is already related to Topic and accessible through the existing assessment Topic relation.

### AI

- No AI input, prompt, output, runtime call, attempt count, log, recommendation, or saved report snapshot changes. `API-TEA-ANALYSIS-001` remains unchanged.

### Tests and verification

- Proposed coverage: API response includes Course for assessment-only topics; UI shows course/topic hierarchy; task expansion and statuses; task-only and assessment-only Topics; no-plan/empty-plan states; read-only behavior and no duplicate task rendering.
- Test and verification execution is deferred until the user requests testing/verification. Do not claim any check passed without running it.

### Existing Documentation

- If approved through governance, update the applicable requirements/API/wireframe downstream artifacts only through baseline release governance. Never edit frozen baseline files as part of implementation.
- Keep CP-006 unchanged as the prior decision record; CP-007 supersedes its UI placement only if approved.

## 8. Risks

If approved:

- Course/topic associations must be grouped using IDs and remain scoped to the Teacher's assigned class and the Student's current plan.
- The topic hierarchy must clearly distinguish assessment data from task status data and avoid rendering a task twice.

If not approved:

- The Teacher retains the previously approved CP-006 task layout and cannot use the proposed drilldown inside the assessment section.

## 9. Proposed Downstream Updates

- [ ] SRS (`FR-TEA-002`)
- [ ] Business Rules (confirm no calculation changes)
- [ ] Use Case Specification (`UC-TEA-002`)
- [ ] API Specification (`API-TEA-STUDENT-002`)
- [ ] Wireframe Specification (`SCR-TEA-004`)
- [ ] OpenAPI contract and generated types
- [ ] UI/API test artifacts (if authorized)
- [ ] AI Contract (no change expected)
- [ ] Database design/migration (no change expected)

## 10. Implementation Hold

**Affected implementation status:** APPROVED FOR IMPLEMENTATION

The requesting user explicitly authorized implementation on 2026-12-15 after reviewing this CP-007 proposal. This is treated as approval of the proposed placement and additive Course response field. CP-006 remains the earlier approved decision and is not edited.

## 11. Decision

**Decision:** APPROVED  
**Reviewer:** Requesting user (explicit implementation instruction)  
**Decision Date:** 2026-12-15  
**Notes:** Approval was given by the user after CP-007 was presented for review.

## 12. Owner presentation amendment — 2026-12-22

Owner directly requested that each Topic header show its existing assessment score and classification (Tốt/Cần củng cố/Ưu tiên) together with the Topic name, without expanding it. The expanded Topic retains evaluation date and task drilldown, avoiding duplicated score/classification. Task-only Topics show no-assessment text rather than a fabricated score.

Owner also requested that **Tiến độ nhiệm vụ** identify overdue Topics. Amend §5's aggregate-only placement to additionally show a concise overdue summary from the existing server-provided `overdueTasks` array: Course, Topic, task title and due date; keep detailed expandable task lists in the Topic drilldown. Empty/no-plan states remain explicit. No new metrics or frontend overdue calculation; no API/schema/state/permission changes. This records the owner's direct amendment to CP-007, not an agent approval or baseline edit. Trace UC/FR-TEA-002, BR-027, API-TEA-STUDENT-002 and SCR-TEA-004.


