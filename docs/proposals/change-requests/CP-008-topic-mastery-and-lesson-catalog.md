# CP-008 — Topic Mastery, Lesson Catalog, and Study Plan Integration

**Status:** APPROVED AS SOURCE PROPOSAL; CONVERTED TO CR-008 v1.0
**Created:** 2026-12-13  
**Author:** Codex  
**Trigger:** CR-008 request following the CR-007 Student lesson and quiz implementation

**Disposition:** Project Owner approved CP-008 and the expanded scope/formula on 2026-12-13. The official downstream change and implementation authority is [CR-008 v1.0](../../implementation/releases/CR-008/Change_Request_CR-008_v1.0_approved.md); read that release for the final formula, dynamic calculation decision, concurrency handling, and acceptance scope. This CP is retained as proposal history and does not override CR-008.

## 1. Summary

Propose updating Student Topic mastery from durable Quiz Attempts, keeping lessons as shared Course/Topic resources, associating generated Study Tasks with an existing Lesson in the same Topic, enriching and expanding the lesson catalog, and showing the resulting mastery in Student screens. Preserve assessment and quiz histories, task completion rules, and the Study Plan Preview → Apply safeguards.

## 2. Reason for Proposal

- [x] Requested behavior does not exist in the active baseline.
- [x] Existing baseline behavior needs extension.
- [x] API/UI/AI behavior needs a change.

CR-007 added Lesson, Quiz, QuizQuestion, QuizAttempt, and nullable StudyTask.lessonId. The current schema places Lesson under Topic, and Topic under Course. The Student lesson API scores and stores attempts, but current score views and Learning Analysis source their Topic score from AssessmentResult. Study Plan Apply validates Topic IDs and creates tasks without choosing a Lesson. The existing seed has three SQL lessons within one Topic, while existing Course/Topic records can support a broader catalog.

Read-only development database survey on 2026-12-13 found 1 Course, 9 Topics, 3 Lessons, 3 Quizzes, 9 Questions, and 1 existing QuizAttempt. All 3 Lessons are in `Databases`; the other 8 Topics currently have no Lessons. These records and the existing attempt must be preserved. The count is a survey snapshot, not a promise about later database state.

## 3. Affected Baseline

| Type | Reference | Current meaning / impact |
|---|---|---|
| Use Cases | `UC-STU-001`, `UC-STU-002`, `UC-STU-004` | Dashboard, Topic results, and Student Learning Analysis use assessment data; proposed mastery also incorporates quiz results. |
| Use Cases | `UC-STU-005`, `UC-STU-006`, `UC-STU-007`, `UC-STU-008`, `UC-STU-009` | Plan preview/apply, task links, progress, and adjustment; generated tasks may be linked to an existing same-Topic Lesson. |
| Requirements | `FR-STU-001`, `FR-STU-002`, `FR-STU-004`, `FR-STU-005`, `FR-STU-007`, `FR-STU-008`, `FR-STU-009` | Extend score source, lesson display, plan-task association, and Student-facing result presentation. |
| Business Rules | `BR-016`, `BR-024`, `BR-025`, `BR-034`, `BR-037`; `OD-11`, `OD-17`, `OD-25`, `OD-28` | Assessment score classification/latest-result behavior, task state, Topic validation, one-Course demo assumption, and AI Topic contract need explicit compatibility updates. |
| API | `API-STU-DASH-001`, `API-STU-RESULT-001`, plan generation/apply APIs, `API-STU-TASK-001/002`; CR-007 lesson and quiz APIs | Student score response semantics change to effective Topic mastery; plan/task responses keep nullable lesson association; quiz submission atomically persists attempt and mastery projection. Exact CR-007 route names are maintained by the implementation contract. |
| Screens | `SCR-STU-001`, `SCR-STU-002`, `SCR-STU-004`, `SCR-STU-005`, `SCR-STU-006`, `SCR-STU-008`; CR-007 lesson catalog/detail/quiz/result screens and Student navigation | Organize catalog by Course/Topic; show richer lessons, score/coverage, and mastery before/after when supported; remove Study Plan ownership presentation. |
| Data | CR-007 Prisma models `Course`, `Topic`, `Lesson`, `Quiz`, `QuizQuestion`, `QuizAttempt`, `StudyTask.lessonId`, and `AssessmentResult` | Keep existing hierarchy and immutable histories; add a durable per-Student/per-Topic mastery projection only if approved; no Lesson ownership by StudyPlan. |
| AI | Student Learning Analysis, Study Plan Generation, Study Plan Adjustment | Student AI inputs should consume effective Topic mastery through the existing backend source. AI does not produce Lesson IDs. Preview → Apply, validation, authorization, transactions, and replay protection remain intact. |

## 4. Current Baseline Behavior

The frozen R3 baseline defines Topic results from the latest `AssessmentResult` per Student–Topic (`BR-034` / `OD-25`), and Student Learning Analysis and plan generation use these assessment results. Study Plan generation receives valid Topic IDs; Apply validates Topic IDs and atomically creates the Plan and Tasks. Task status transitions and progress are based on TODO/COMPLETED StudyTask state.

CR-007 is a user-approved change proposal implementation record, not a revision to the frozen baseline. Current implementation has a shared `Course → Topic → Lesson → Quiz → QuizQuestion` structure, per-Student append-only QuizAttempt records, and nullable `StudyTask.lessonId`. Quiz submission stores score and review, but does not update the Topic score used by existing Student dashboard/AI flows. Plan Apply does not associate a task with a Lesson. Current development seed content defines three SQL lessons in one Topic.

## 5. Proposed Behavior

### 5.1 Effective Topic mastery

1. Retain every `QuizAttempt` and every original `AssessmentResult`; never overwrite either source history.
2. On successful quiz submission, in the same database transaction, create the attempt and upsert the Student–Topic effective-mastery projection for the Lesson's Topic.
3. Calculate one Quiz score per distinct Lesson: use that Student's most recent submitted attempt for the Lesson's Quiz. Average those per-Lesson scores, so repeated retries on one Lesson do not give it extra weight.
4. Proposed formula, pending approval:
   - Assessment and Quiz data both exist: `0.30 × latest AssessmentResult score + 0.70 × mean(latest Quiz score for each distinct Lesson in the Topic)`.
   - Only Assessment exists: latest AssessmentResult score.
   - Only Quiz exists: mean(latest Quiz score per distinct Lesson).
   - Neither exists: no mastery value; do not represent missing data as zero.
5. Recalculate only the submitting Student and the Lesson's Topic. A retake replaces that Lesson's contribution with its latest score; it does not accumulate points.
6. Reuse the existing score classification thresholds and backend classification rules. Return assessment coverage as `quizzed distinct Lessons / published Lessons in Topic` where that denominator is defined.
7. Make the existing Student score/dashboard and AI input path use this effective score after recalculation. Keep Teacher metrics and Teacher integrations out of this change; they continue using their current approved assessment semantics unless a separate change is approved.
8. Quiz result may show mastery before and after only when both values are returned by the backend. The result/history remains scoped to its owning Student.

### 5.2 Shared Lesson catalog and Study Task relation

1. Lesson remains a shared resource under Topic and Course, with no direct ownership by Student or StudyPlan.
2. Catalog groups/filters by existing Course and Topic and is accessible to an authenticated Student whether or not they have a StudyPlan.
3. Study Plan AI output continues to contain only validated Topic/task data. Backend Apply selects an existing published Lesson from the same Topic for a StudyTask, using a deterministic relevance rule based on task title/goal and Lesson title/description; if no candidate exists, `lessonId` stays null. AI cannot propose a `lessonId`, and no Lesson is created during generation/apply.
4. Keep nullable StudyTask → Lesson with `SetNull`. Removing/archiving a plan cannot delete Lesson, Quiz, Question, or QuizAttempt. Opening a Lesson or submitting a Quiz does not change task status.
5. Keep Preview → Apply, apply-time validation, ownership, and atomic plan/task creation unchanged apart from validating the optional selected Lesson belongs to the task's Topic.

### 5.3 Lesson content and catalog

1. Present objectives, explained theory, worked example with sample data/code and explanation, practice, common mistakes/key points, and a roughly five-question quiz with recognition, understanding, and application levels.
2. Add answer explanations only after submission; correct answers remain absent from pre-submit API responses.
3. Reuse the current Lesson detail renderer and storage fields where they can represent the content. Add fields/schema only if a concrete content requirement cannot be represented safely in the existing fields.
4. Expand idempotent development seed content toward 24 lessons across at least 8 existing Topics when the actual Course/Topic catalog permits it; timeboxed fallback is at least 12 lessons across 4 existing Topics. Do not create duplicate Course/Topic records to hit counts.
5. Preserve existing Lesson, Quiz, and Question IDs where attempts already exist. New/expanded seed updates must not delete attempts or silently replace the meaning of existing question IDs/reviews.

## 6. Why Existing Baseline Cannot Satisfy the Request

The frozen latest-AssessmentResult rule does not include Quiz Attempts, and original AssessmentResult records are explicitly to remain unmodified. Applying quiz performance as current Topic mastery therefore requires a revised business rule and a distinct derived value/projection that is consumed by existing Student views and AI inputs. The existing plan contract has no Lesson selection behavior, and the requested UI organization/content goes beyond CR-007's first catalog implementation. These changes are observable and cannot be approved as implementation-only details.

## 7. Impact Analysis

### Requirements / Use Cases

- Extend Student dashboard/results, Student Learning Analysis, Study Plan Generation/Adjustment inputs, catalog, lesson, quiz result/history, and task-resource behavior.
- No change to manual StudyTask completion, assessment submission/history, or Teacher/Admin business flows.

### Business Rules

- Add the mastery formula and score-source precedence, latest-per-Lesson retry behavior, no-zero-for-missing rule, coverage denominator, and transactional update invariant.
- Clarify distinction between immutable AssessmentResult history and effective Student Topic mastery.
- Add same-Topic Lesson selection and nullable fallback for StudyTask; AI cannot invent Lesson identifiers.

### API

- Extend Student dashboard/result payloads with effective score, source/coverage metadata, and optionally before/after mastery on quiz result.
- Quiz submission persists QuizAttempt and mastery projection atomically; history remains append-only and owner-scoped.
- Plan Apply associates a valid existing Lesson only after backend Topic validation. Preserve API paths where possible; document any contract additions before implementation.

### UI / Wireframe

- Catalog organized by Course/Topic, independent of StudyPlan.
- Lesson detail sections for goals, explanation, example, practice, mistakes/key points, and quiz entry.
- Quiz result shows actual result, optionally mastery delta, and history entry points.
- Study Tasks link only to shared Lesson Detail; no inline learning session or plan-owned Lesson label.

### Database

- Existing Course→Topic→Lesson and nullable Task→Lesson relations appear structurally adequate.
- Likely additive table: unique `(studentId, topicId)` current mastery projection with score, classification inputs/coverage, and recalculation timestamp. Decide fields/precision and source snapshots during approved implementation plan.
- No cascade deletion from StudyPlan to Lesson/Quiz/QuizAttempt; preserve existing `Restrict`/`SetNull` semantics.
- Seed changes must be idempotent, stable-ID, non-destructive, and safe with existing attempts.

### AI

- AI endpoints/models need no change. Backend supplies effective Student Topic scores using existing validated DTO paths.
- Plan-generation AI continues returning Topic task data only. Lesson choice is deterministic backend behavior after AI validation and must not weaken Preview → Apply or replay protection.
- Adjustment continues to use actual task completion state; Quiz does not auto-complete tasks.

### Tests

- Unit/integration: formula boundaries, retry-per-Lesson behavior, missing source data, cross-Topic isolation, Student isolation, transactional rollback, classification, and coverage.
- API/E2E: submit → reload effective score, Student with no plan can browse/learn, same-Topic task link, no matching Lesson fallback, ownership, plan preview/apply security and replay behavior, seed rerun/history preservation.
- Regression: Student dashboard, assessment results, Learning Analysis, plan generation/apply/adjustment, task completion/progress.
- Inspect the three previously reported Teacher integration issues for regression relevance only; do not add Teacher fixes to this scope.

### Existing Documentation

- CR-007 implementation proposal and its route/schema references should be updated as implementation evidence after approval; do not change frozen R3 files as part of this proposal.
- The CR approver/maintainer decides whether to issue CR-008 and the downstream R4 baseline/document revisions before implementation.

## 8. Risks

If approved:

- The 30/70 weighting and latest-per-Lesson policy are new product rules; different weighting changes score classification and AI recommendations.
- Student effective mastery may differ from Teacher metrics, which remain assessment-only in this scope; a later approved decision may be needed for shared cross-role semantics.
- A persisted projection can drift if any attempt writer bypasses the common transaction; all write paths must be identified and covered.
- The development database already contains 1 QuizAttempt; existing quiz seed questions/reviews require stable IDs and careful content edits to preserve historical meaning.
- Catalog targets depend on the actual existing Course/Topic seed/database; requested counts are targets, not grounds to create duplicate taxonomy records.

If rejected:

- Quiz results remain isolated from the Topic score consumed by current Student dashboard and AI flows.
- Generated tasks may remain unlinked to lessons even when relevant lessons exist.

## 9. Proposed Downstream Updates

- [x] SRS
- [x] Business Rules
- [ ] Use Case Diagram
- [x] Use Case Specification
- [ ] Activity Diagram
- [x] API Specification
- [x] UI Sitemap
- [x] Wireframe Specification
- [ ] Architecture
- [ ] AI Contract
- [x] Database Design
- [x] Test artifacts
- [x] CR-007 implementation traceability / release notes

This is impact analysis only. Frozen and governed artifacts remain unchanged until a designated approver issues CR-008 and authorizes revisions.

## 10. Implementation Hold

**Affected implementation status:** BLOCKED PENDING HUMAN REVIEW

Do not implement mastery formula, catalog behavior/content expansion, or Study Plan Lesson association until approval is explicit. Existing approved CR-007 behavior is not otherwise altered by this proposal.

## 11. Decision

**Decision:** PENDING HUMAN REVIEW  
**Reviewer:**  
**Decision Date:**  
**Notes:**

Codex has not approved this proposal or converted it into an official CR.
