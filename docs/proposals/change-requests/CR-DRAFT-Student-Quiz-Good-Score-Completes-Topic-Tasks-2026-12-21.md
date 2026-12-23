# CR-DRAFT — Auto-complete Topic StudyTasks after a GOOD quiz result

**Status:** Approved by the user in conversation on 2026-12-21; implementation is authorized within this proposal's scope.
**Date:** 2026-12-21

## 1. Requested change

After a Student quiz attempt is successfully scored and saved, automatically
complete that Student's `TODO` StudyTasks in the current StudyPlan whose
`topicId` matches the quiz's Topic, when the current Topic mastery score is
classified as `GOOD` by the existing `classifyAssessmentScore` function.

Use the current aggregated Topic score exposed as `AssessmentResultView.score`.
Do not add or alter a score threshold. `GOOD` continues to mean score >= 80.

## 2. Reason for proposal

The approved R3 task flow makes task completion a Student-controlled status
change. CR-007 added stored quiz attempts but explicitly kept quiz completion
from changing StudyTask status. Auto-completing matching tasks based on a quiz
result changes both rules, so implementation requires change approval.

## 3. Affected baseline and approved change references

| Area | Reference | Impact |
|---|---|---|
| Student requirements | `FR-STU-007`, `FR-STU-008` in `SRS_v1.6_baseline_final.md` | Adds automatic task completion after a qualifying quiz result; existing manual completion and progress remain. |
| Use case | `UC-STU-007` in `Use_Case_Specification_v1.2_baseline_rev1.md` | Adds a quiz-triggered completion path to task management. |
| Business rules | `BR-016`, `BR-024`, `BR-025`, `BR-027`, `BR-034` in `Business_Rules_v1.4_baseline_rev1.md` | Reuses the fixed classification, current-plan, status/completedAt, progress, and latest-Topic-result rules. |
| Task API | `API-STU-TASK-002` in `API_Specification_v1.5_baseline_final.md` | Adds a backend-triggered status transition without changing the manual PATCH contract. |
| Screens | `SCR-STU-006` in `UI_Sitemap_v1.1_baseline.md`; lesson/quiz screens added by CR-007 | A completed task and derived progress become visible in existing views. No new screen is proposed. |
| Data | `AssessmentResult`, `QuizAttempt`, `StudyTask`, `Topic` in `Database_Design_v1.0_baseline_final.md` and current Prisma schema | Uses existing Topic relations and existing persistence; no schema migration or new threshold is proposed. |
| Previously approved extension | CR-007, sections 1, 5, and 7 | Amends the rule that quiz activity does not change task status and task completion remains manual. |

## 4. Current behavior

`POST /api/v1/student/quizzes/:quizId/attempts` scores answers on the backend
and persists an append-only `QuizAttempt` in a transaction. Retakes create
additional attempts.

The quiz submit flow does not insert a new `AssessmentResult` row. The current
Topic result is derived by `getStudentTopicMastery`: it combines the latest
stored `AssessmentResult` with the latest quiz attempt per published lesson
(30% assessment score and 70% quiz average when both exist). The submit
response returns this derived Topic mastery.

StudyTask status changes are currently made through
`PATCH /api/v1/student/study-tasks/{taskId}/status`. The backend updates task
status, `completedAt`, current-plan status, and derived progress atomically.
Opening or completing a lesson or quiz does not alter tasks under CR-007.

## 5. Proposed behavior

1. Keep quiz scoring, answer review, and append-only attempt history unchanged.
2. In the same database transaction that saves a successful attempt, compute
   the current aggregated Topic score using the existing Topic mastery logic.
3. Classify that score using `classifyAssessmentScore`. If it is not `GOOD`,
   do not change any StudyTask or StudyPlan.
4. If it is `GOOD`, find the Student's current StudyPlan and only its tasks
   whose `topicId` equals the quiz Topic. Mark matching `TODO` tasks
   `COMPLETED` and set `completedAt` once. Do not rewrite already completed
   tasks or their timestamps. Do not touch archived plans or other Students'
   tasks.
5. Recompute the current plan status using the existing all-tasks-complete
   rule. Existing progress reads continue calculating their metrics from the
   resulting task state through `calculateProgress`; no progress row or new
   response field is added.
6. Repeated quiz submissions do not create duplicate tasks or rewrite
   completed tasks. If a Student manually undoes a task and later submits a
   qualifying GOOD attempt, that new attempt may complete the matching TODO
   task again.
7. Keep manual completion and undo behavior unchanged. Make no changes to AI
   flows.

## 6. Transaction and failure behavior

The quiz attempt, matching task transitions, and resulting StudyPlan status
must commit or roll back together. Reuse a transaction-aware task transition
helper shared with `StudentTasksService.updateStatus`, so both paths apply the
same ownership/current-plan checks, `completedAt` rule, plan status rule, and
progress calculation. Preserve safe handling of concurrent quiz submissions
and manual task updates; retry serialization conflicts with a bounded retry
policy where required by the chosen transaction isolation.

If persistence or task-state recalculation fails, roll back the new quiz
attempt as well. A retry of the request must not leave duplicate task changes
or reset an existing `completedAt` value.

## 7. Verification scope after approval

- GOOD aggregated Topic score completes only the matching Student's TODO
  tasks in the current plan; completion timestamps and plan status are correct.
- Non-GOOD score leaves task and plan state unchanged.
- Retaking a quiz creates a new attempt but does not rewrite already completed
  tasks or timestamps; a later GOOD result can complete a task the Student
  previously undid.
- Tasks from other Topics, Students, and archived plans remain unchanged.
- Manual complete/undo still works and progress reads reflect the resulting
  task state through `calculateProgress`.
- Transaction failure rolls back the quiz attempt and task/plan changes.
- Run applicable API unit, integration, baseline, lint, typecheck, and build
  checks after implementation approval.

## 8. Implementation impact

- Refactor the existing task state-transition logic into a transaction-aware
  helper that can be called by manual task updates and quiz submission.
- Call that helper from the existing quiz submission transaction after the
  Topic score is derived and classified.
- Add unit and database integration coverage for GOOD/non-GOOD, retries,
  matching Topic ownership, current/archived plans, manual undo, progress, and
  rollback/concurrency behavior.
- No Prisma schema or migration changes, public endpoint changes, response
  shape changes, new score thresholds, or AI changes are proposed.

## 9. Approval record

| Reviewer | Decision | Date | Notes |
|---|---|---|---|
| User | Approved | 2026-12-21 | Approval received in conversation; frozen baseline files remain unchanged. |
