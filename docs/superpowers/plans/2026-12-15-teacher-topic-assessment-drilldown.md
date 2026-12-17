# Implementation Plan — Teacher Topic Assessment Drilldown

## Outcome and boundaries

Within the existing Teacher student detail screen (`SCR-TEA-004`), make the **Kết quả đánh giá theo chủ đề** section the only place where a Teacher drills into Courses, Topics, and current StudyPlan tasks:

- Expand/collapse a Course to show its Topics.
- Expand/collapse a Topic to show its latest assessment (when present) and matching current-plan tasks.
- Expand a task to view its available metadata: title, Course, Topic, due date, status, and overdue state.
- Keep the screen read-only. Add no route, screen, task mutation, or AI call.

Move the per-task lists currently rendered in **Tiến độ nhiệm vụ** into this hierarchy to avoid showing each task twice. Preserve aggregate metrics and counts in the existing summary area.

Task descriptions/instructions are not present in `TeacherStudyPlanTaskDto`; this plan does not introduce those fields. It only exposes metadata already returned for current-plan tasks.

## Approval and baseline boundary

The approved `CP-006-teacher-current-plan-task-visibility.md` records the earlier approved placement in a separate task section. Preserve that record unchanged. Create a new `CP-007` DRAFT that supersedes only the UI placement/interaction decision and adds the Course association needed for assessment topics. Do not edit any file under `docs/baseline/`.

Implementation is blocked until the requesting user reviews and approves CP-007. The plan itself must also have a current `Approved` Plan Review Gate verdict before execution. An approval of CP-006 does not approve the new placement or additive assessment response field.

## Traceability

- Use Case / requirement: `UC-TEA-002`, `FR-TEA-002`.
- Business rules: `BR-027`, `OD-39` (current StudyPlan scope); existing overdue calculation.
- API: `API-TEA-STUDENT-002`, `GET /api/v1/teacher/classes/{classId}/students/{studentId}`.
- Screen: `SCR-TEA-004`, `/giao-vien/lop-hoc/[classId]/sinh-vien/[studentId]`.
- AI boundary: `FR-TEA-005`, `API-TEA-ANALYSIS-001`, and `AI-REQ-013` remain unchanged; this read-only drilldown does not invoke AI or change analysis inputs, prompts, reports, or logs.

## Proposed screen behavior

1. Course controls are semantic buttons with visible labels and `aria-expanded`; activating one reveals or hides that Course's Topics.
2. Topic controls are nested under Course and reveal or hide that Topic's latest assessment row and current-plan tasks.
3. A topic with an assessment shows score, classification, and evaluation date. A topic without a latest assessment shows a clear “Chưa có kết quả đánh giá gần nhất” state.
4. Tasks are grouped under their Course and Topic and labeled `TODO` / “Chưa hoàn thành” or `COMPLETED` / “Đã hoàn thành”. A task row expands to show due date and overdue state, alongside its status. The overdue marker remains backend-derived and follows existing overdue semantics.
5. An assessed topic with no matching current-plan tasks shows “Chủ đề chưa có nhiệm vụ trong kế hoạch hiện tại”. A current-plan task topic with no assessment still appears and shows the no-assessment state.
6. With no current plan, retain assessment topics and show the no-current-plan state inside each expanded topic. An empty current plan shows no tasks without changing assessment data.
7. Course/topic/task expansion remains usable by keyboard, shows focus, announces expanded state, and reflows on narrow viewports. Do not rely on color alone for task status/overdue.

## Data and API constraints

`StudentAssessmentResultItemDto` currently contains `topic {id, name}`, score, classification, and `evaluatedAt`; it has no Course. `TeacherStudyPlanTaskDto` contains Course/Topic IDs and names and the task status/due/overdue fields. Therefore, tasks alone cannot associate every assessment topic with its Course, especially when a topic has no current-plan task.

CP-007 must propose an additive Course brief (`id`, `name`) on each assessment result in `API-TEA-STUDENT-002`. Use Course and Topic IDs for grouping, not names. Build the visible hierarchy from the union of assessment topics and current-plan task topics. Do not change route, authorization, response error semantics, progress calculations, or current-plan selection. Keep archived-plan tasks excluded per `BR-027` / `OD-39`.

## Work sequence and gates

### Proposal preparation (may happen before implementation approval)

1. Draft `docs/proposals/change-requests/CP-007-teacher-topic-assessment-drilldown.md` from the template. Record current vs proposed behavior, affected IDs/API/screen, additive Course data, empty states, read-only permissions, AI impact, and implementation impact. Leave status `DRAFT`; request user review rather than self-approving it. Preserve CP-006 unchanged as the earlier approved decision.
2. Stop and wait for the requesting user's explicit approval of CP-007. CP-006 approval does not approve the new placement or additive assessment response field.

### Implementation (only after CP-007 approval and this plan's Approved Plan Review Gate)

1. Extend `StudentAssessmentResultItemDto` and the teacher service query to include the Topic's Course brief; regenerate the OpenAPI contract and generated TypeScript types through the repository's existing workflow.
2. Update only `apps/web/app/giao-vien/lop-hoc/[classId]/sinh-vien/[studentId]/student-detail.tsx` for the new hierarchy and interactions. Relocate task rows from the standalone task list into the topic drilldown while keeping progress metrics/counts. Preserve the current readonly indicator and error/loading handling.
3. Keep DTO/API authorization checks intact and verify that the expanded data stays scoped to the Teacher's assigned Class and the Student's current plan.

## Verification and completion gates

No implementation or verification is performed as part of this planning task. In a later execution task, run the focused Teacher UI/API checks and applicable repository gates only when the user authorizes testing/verification. Candidate checks are:

- `pnpm.cmd --filter @dacn/web test -- app/giao-vien/teacher-ui.test.tsx`
- `pnpm.cmd --filter @dacn/api test -- teacher.service.spec.ts` and relevant API/contract checks for the additive response field.
- `pnpm verify:baseline`
- `pnpm lint`
- `pnpm typecheck`
- `pnpm test`
- `pnpm build`
- `pnpm test:integration` because the public API response changes, even though no database migration is planned.

These checks are listed for the later implementation plan only; they are deferred under the current instruction not to add or run tests unless the user asks for testing/verification. Record each check as `PASS`, `FAIL`, `NOT RUN`, or `BLOCKED` based on fresh execution; never infer a passing result. Do not modify or regenerate the baseline manifest. If checks remain unauthorized, report them as `NOT RUN` and hand off the manual scenarios: courses with multiple topics, assessment-only topics, task-only topics, mixed TODO/COMPLETED tasks, overdue tasks, no plan, and empty plan.

## Plan Review Gate

**Verdict:** Approved  
**Review:** Fresh read-only reviewer, 2026-12-15  
**Proposal approval:** CP-007 explicitly approved by the requesting user on 2026-12-15 before implementation.

Any material plan change requires another review.
