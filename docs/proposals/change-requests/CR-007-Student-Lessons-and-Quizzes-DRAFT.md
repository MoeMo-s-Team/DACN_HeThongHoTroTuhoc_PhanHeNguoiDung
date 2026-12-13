# CR-007 — Student Lessons, Quizzes, and Study Task Links (DRAFT)

**Status:** Approved by user in conversation on 2026-12-13; implementation authorized within this proposal's scope.

## 1. Decision requested

Approve an independent Student lesson catalog and lesson detail flow, backend-scored quizzes with durable per-attempt history, and an optional explicit Lesson relation on StudyTask. Replace the inline study session currently shown in Study Tasks with a link to the shared lesson detail page. Keep manual task completion and all existing AI flows unchanged.

## 2. Reason for proposal

The requested learning flow requires product behavior absent from the active R3 baseline: Students can browse lessons independently of StudyPlans, answer lesson quizzes, receive backend scores, and retrieve prior attempts. The current implementation has only Course, Topic, AssessmentResult, StudyPlan, and StudyTask; it has no Lesson, Quiz, Question, or quiz-attempt entity or endpoint. Implementing the requested flow would add screens, APIs, and persisted business data.

## 3. Affected baseline references

| Area | Active reference | Impact |
|---|---|---|
| Student requirements | `FR-STU-007` and `FR-STU-008` in `SRS_v1.6_baseline_final.md` | Extend task learning-resource navigation; existing completion/progress rules stay unchanged. Add lesson and quiz requirements. |
| Use cases | `UC-STU-007`, `UC-STU-008` in `Use_Case_Specification_v1.2_baseline_rev1.md` | Extend task flow; add independent browse/read/submit/review use cases. |
| Business rules | `BR-001`, `BR-024`, `BR-025` | Preserve authentication, ownership, and task state rules; add answer confidentiality, scoring, and attempt-history rules. |
| API | `API-STU-TASK-001/002` and `API-STU-PROGRESS-001` in `API_Specification_v1.5_baseline_final.md` | Add lesson catalog/detail, quiz submission, and owned attempt-history endpoints; optionally add `lessonId` to task response. Existing task status contract remains unchanged. |
| Screens | `SCR-STU-006`, `UI_Sitemap_v1.1_baseline.md`, and Student navigation | Replace inline learning UI with a link; add lesson catalog/detail and quiz/result screens/routes. |
| Data | `Database_Design_v1.0_baseline_final.md`; current Prisma schema | Add Lesson/Quiz/Question and immutable QuizAttempt persistence, plus optional StudyTask→Lesson relation. No LearningProgress table is needed. |

## 4. Current behavior

Student can list and update tasks in their current StudyPlan. Backend validates role and ownership and computes task progress. The UI currently provides an inline learning session in Study Tasks. Course/Topic records exist, but the Prisma schema, API, routes, and seed data contain no independent lessons, quizzes, questions, or quiz attempt history. Dashboard progress is derived from StudyTask status.

## 5. Proposed behavior

1. Student may browse published lessons by Course/Topic without a StudyPlan or StudyTask.
2. Lesson detail shows stored lesson content and an entry to its quiz.
3. Quiz questions and choices are returned without correct-answer data. Submission is authenticated; backend validates the selected choices, computes the score, and creates a new attempt record. Result/history reads are restricted to the owning Student.
4. Each attempt is retained; retries create new records. Result detail includes total/correct counts, score, and answer review after submission.
5. StudyTask may optionally reference a Lesson by ID. The task list links to the same lesson detail route when linked. Unlinked tasks retain current behavior. Opening/finishing a lesson or quiz does not change task status; task completion remains manual.
6. Existing dashboard progress and AI Learning Analysis, plan preview/apply, and plan adjustment contracts and logic remain unchanged.

## 6. Implementation impact

- Add Prisma Lesson, Quiz, Question/choice storage and QuizAttempt/answer snapshot persistence, with additive migration and idempotent development seed for a small set of database lessons.
- Add Student-only lesson, quiz-submit, and attempt-history API endpoints with server-side scoring and ownership checks; do not expose answer keys before submission.
- Add Student navigation, catalog/detail/quiz/result/history UI and task links; remove only the inline learning panel.
- Update generated API contracts, backend/frontend tests, seed validation, and one browser end-to-end flow.
- No new AI endpoint or dependency. Existing StudyTask status endpoint and progress calculation are unchanged.

## 7. Compatibility and data safety

The StudyTask→Lesson relation is nullable so existing and generated tasks remain valid. Existing Course, Topic, plans, tasks, and attempt-free student records are preserved. The migration is additive; the seed must use stable identifiers/upserts and must not delete existing records. Existing lesson quiz attempts, once written, are append-only.

## 8. Approval record

| Reviewer | Decision | Date | Notes |
|---|---|---|---|
| User | Approved in conversation | 2026-12-13 | Approval received in this session; frozen baseline files remain unchanged. |
