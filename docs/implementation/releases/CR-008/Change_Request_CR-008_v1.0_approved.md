# CHANGE REQUEST — CR-008
## Topic Mastery, Lesson Catalog, and Study Plan Integration

**Change ID:** `CR-008`  
**Version:** 1.0  
**Date:** 2026-12-13  
**Status:** APPROVED — DOWNSTREAM IMPLEMENTATION AUTHORIZED  
**Authority:** User approved CP-008, its mastery formula, and expanded scope in conversation on 2026-12-13.  
**R3 freeze:** `DACN-REQ-UC-BL-2026-10-26-R3` remains immutable.  
**Source proposal:** `docs/proposals/change-requests/CP-008-topic-mastery-and-lesson-catalog.md`

## 1. Approved change

CR-008 makes Student Topic mastery a derived view over existing, immutable assessment and quiz histories; establishes Lesson as a shared Course/Topic resource independent of StudyPlan; links StudyTasks only to relevant existing Lessons from their own Topic; and improves the Student catalog, content, and seed breadth. This CR is downstream authority and does not edit or replace any R3 baseline file or manifest.

## 2. Normative Topic mastery rule

1. For a Student and Topic, select the most recent `AssessmentResult` by `evaluatedAt` and the most recent `QuizAttempt` for each distinct Lesson in the Topic. Attempt order is `submittedAt`, with a stable identifier tie-break for deterministic results.
2. If both assessment and quiz scores exist, effective mastery is `0.30 × latest AssessmentResult score + 0.70 × arithmetic mean(latest QuizAttempt score per distinct Lesson)`.
3. If only assessment exists, use its score. If only quiz exists, use the mean per-Lesson quiz score. If neither exists, mastery is unassessed/null, never zero by default.
4. A retry replaces only that Lesson's current contribution. Do not weight by retry count, accumulate retries, or overwrite/delete any `AssessmentResult` or `QuizAttempt` history.
5. Recompute from complete stored histories on Student mastery reads and after quiz submission. Any new AssessmentResult is reflected by the next read. If a future AssessmentResult writer is added, it must use the same calculation and consistency rule; no parallel score formula is allowed.
6. Preserve existing mastery classification thresholds and exact-boundary behavior. Assessment/quiz score values remain 0–100.
7. Student screens and Student AI consumers use one shared effective-mastery implementation: dashboard, Topic Results, Learning Analysis, Plan Generation, and Plan Adjustment. The Adjustment AI input receives effective mastery for Topics represented in its TODO tasks. This requires a versioned Schema Pack Release 2 overlay for Adjustment input and an internal schema selection update; the new optional input field stays optional for protocol compatibility, while NestJS always supplies the computed values. Bump Adjustment `promptVersion` to `stu-study-adjust-v2`; keep immutable Schema Pack Release 1 unchanged. Its endpoint, task key, model, output semantics, task mutations, and Preview → Apply behavior remain unchanged. Capacity/conformance evidence for the expanded Adjustment input must be revisited before any live-runtime readiness claim. Do not change Teacher metrics or behavior in this CR.
8. Where supported by actual backend data, expose quiz coverage as distinct Lessons with a QuizAttempt divided by published Lesson count for that Topic. A missing denominator is null/unavailable, not fabricated. Quiz result may show before/after mastery and coverage only when computed by backend.

The approved implementation plan selects dynamic derivation from immutable source histories instead of a mastery projection table. A score read uses one PostgreSQL Repeatable Read snapshot for both assessment and attempt sources. The selected latest rows use stable identifier tie-breaks. Successful QuizAttempt creation is append-only; the next effective-score read includes that committed attempt. Concurrent commits may be outside an already-open snapshot, but appear on subsequent reads. Newly inserted AssessmentResults likewise appear on the next read; there is no AssessmentResult writer in the current API source. Therefore this release needs no mastery projection, backfill table, migration, or historical data rewrite. All pre-existing QuizAttempts, including the one found in the development DB survey, participate automatically. If implementation evidence makes a projection unavoidable, stop for an amended approved plan and implement an idempotent safe backfill, concurrent-write protection, and integration consistency tests before use.

## 3. Shared Lesson and StudyTask rules

- Keep the hierarchy `Course → Topic → Lesson`; Lessons are reusable resources and are not owned by Students or StudyPlans.
- Students may browse/read published Lessons with no StudyPlan. Catalog grouping/filtering is by actual Course and Topic.
- `StudyTask.lessonId` remains nullable. Plan generation AI must not return or invent Lesson IDs and must not create Lessons. Backend associates only a published Lesson that belongs to the task Topic and has deterministic relevance to its title/goal and Lesson title/description. No random same-Topic selection. No sufficiently relevant candidate means null.
- Plan Apply and supported Adjustment Apply use the backend matcher, validating Topic membership and preserving authorization, preview → apply, transaction, validation, and replay-protection semantics. Adjustment does not change task status, Topic, title, or goal outside existing approved behavior.
- StudyTask links lead to the shared Lesson Detail route. No inline task lesson UI is permitted. Opening Lessons or submitting Quiz never marks a task complete.
- Deleting, archiving, or replacing a StudyPlan must not delete Lesson, Quiz, QuizQuestion, or QuizAttempt. Existing foreign-key retention behavior remains restrictive/set-null as applicable.

## 4. Lesson content and development catalog

- Use Vietnamese suitable for IT students. Each Lesson includes learning objectives, explained theory, a concrete worked example with sample code/data where useful, result explanation, practice, common mistakes/key points, and a relevant Quiz with about five recognition, understanding, and application questions.
- Keep correct answers hidden before submission. Show answer explanation after submission using current QuizAttempt review support.
- Reuse existing Lesson content fields/renderer when sufficient; avoid a new editor or unnecessary schema. Do not rewrite existing Question meaning where an Attempt exists. Keep Lesson, Quiz, and Question identifiers stable; add new questions with stable identifiers/positions and make seed idempotent without deleting Student data/history.
- Use all 9 existing Topics in the surveyed 1-Course development database; do not create duplicate taxonomy. Priority is at least one quality Lesson per Topic, then target 18 Lessons total and about 5 questions per Lesson as time/content allow. The stretch target is 3 Lessons per Topic (27 total). Counts are goals, not permission for shallow/duplicated content.

## 5. Affected traceability

| Artifact | Affected references and approved downstream meaning |
|---|---|
| SRS / Business Rules | `FR-STU-001`, `FR-STU-002`, `FR-STU-004`, `FR-STU-005`, `FR-STU-007`, `FR-STU-008`, `FR-STU-009`; `BR-016`, `BR-024`, `BR-025`, `BR-034`, `BR-037`; `OD-11`, `OD-17`, `OD-25`, `OD-28`. AssessmentResult remains immutable source history; Student effective mastery follows §2. Teacher semantics remain unchanged. |
| Use Cases | `UC-STU-001`, `UC-STU-002`, `UC-STU-004`, `UC-STU-005`, `UC-STU-006`, `UC-STU-007`, `UC-STU-008`, `UC-STU-009`; Student catalog/lesson/quiz behavior as added by CR-007 and refined here. |
| API | Existing CR-007 Student lesson/list/detail/quiz/attempt APIs, `API-STU-DASH-001`, `API-STU-RESULT-001`, Study Plan Generate/Apply/Adjustment, and `API-STU-TASK-001/002`. Keep routes and auth/ownership. Extend response DTOs only where needed for actual mastery/coverage/before-after values; do not add AI endpoints. |
| UI | `SCR-STU-001`, `SCR-STU-002`, `SCR-STU-004`, `SCR-STU-005`, `SCR-STU-006`, `SCR-STU-008`; CR-007 catalog, lesson, quiz, and result views. Course/Topic catalog is independent of plans; task uses shared Lesson Detail. |
| Data | Existing `Course`, `Topic`, `Lesson`, `Quiz`, `QuizQuestion`, `QuizAttempt`, `AssessmentResult`, and nullable `StudyTask.lessonId`. Dynamic mastery means no new projection table/migration unless reviewed amendment is approved. |
| AI | Student Learning Analysis, Plan Generation and Adjustment source Student mastery from shared backend calculation. Adjustment uses a versioned Release 2 input schema overlay and `promptVersion` v2; Release 1 remains byte-for-byte unchanged. Endpoint/model/task key/output schema and behavior remain unchanged. Lesson selection stays backend-owned. Reassess capacity/conformance for the expanded Adjustment input before claiming runtime readiness. |

## 6. Verification requirements

Tests must verify: formula and classification; assessment-only/quiz-only/unassessed; retries do not accumulate; historical attempts and new AssessmentResults are reflected; same-Topic and Student isolation; concurrent submissions and deterministic tie handling; Dashboard/Topic Results/Analysis/Generation/Adjustment share the same score; no plan is needed to study; catalog grouping; relevant task match/no-match/cross-Topic exclusion; task status remains manual; Student ownership; seed rerun preserves IDs, meanings, and history; plan Preview → Apply/transaction/replay behavior remains valid; Student regression.

Run applicable API unit/integration, web tests, E2E, baseline verification, contracts, lint, typecheck, and build. A live AI runtime must be explicitly distinguished from payload/contract checks. Demo the approved end-to-end sequence and report actual DB counts and any unverified item.

## 7. Explicit exclusions and constraints

- No Teacher/Admin behavior changes or Teacher bug fixes.
- No AI model/endpoint changes, no task auto-completion, no task inline learning UI, no duplicate Course/Topic, no destructive seed/reset, no StudyPlan-owned Lesson or cascading deletion of learning history.
- No Baseline R3 file, freeze record, or manifest modification.
- No in-place modification of the released AI Schema Pack Release 1; CR-008's Adjustment input extension uses a scoped Release 2 overlay recorded outside Baseline R3.
- CR-008 does not claim live AI runtime verification unless it is actually performed.

## 8. Approval record

**Decision:** APPROVED  
**Approver:** User / Project Owner  
**Decision date:** 2026-12-13  
**Approved formula:** §2, all seven user-approved conditions recorded 2026-12-13.  
**Approved scope:** CP-008 plus expanded requirements in §2–§7, as recorded in conversation 2026-12-13.  
**Notes:** This is downstream authority only. R3 and its manifest remain frozen. No Git merge or commit is authorized by this record.
