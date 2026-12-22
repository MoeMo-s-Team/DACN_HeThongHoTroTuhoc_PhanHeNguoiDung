# CP-012 — Student Quiz History Page and Filters

**Status:** Approved by user in conversation on 2026-12-22; implementation authorized within this proposal's scope.  
**Created:** 2026-12-22  
**Author:** Codex  
**Trigger:** User request to move Student Quiz history to a dedicated page and add filters.

## 1. Summary

Move the Student's Quiz attempt history from each lesson detail page to a dedicated `Lịch sử Quiz` page at `/sinh-vien/lich-su-quiz`, linked from the Student learning menu. The page lists the authenticated Student's attempts newest first and supports filtering by lesson, submitted date range, and existing score classification. Keep Quiz submission, stored attempt records, and the current result detail page intact.

## 2. Reason for Proposal

- [x] Requested behavior does not exist in the active baseline.
- [x] Existing baseline behavior needs to change.
- [x] API/UI behavior needs to change.

The R3 baseline has no dedicated Student lesson/Quiz history screen or Quiz attempt-list endpoint. The user-approved CR-007 extension added the lesson/Quiz flow and attempt history inside lesson detail; moving that history and filtering across all lessons changes observable UI and requires a new read API.

## 3. Affected Baseline

| Type | Reference | Current meaning / impact |
| --- | --- | --- |
| Use Case | `UC-STU-007`; proposed `UC-STU-010` | `UC-STU-007` covers Student tasks and was extended by approved CR-007 with lesson/Quiz learning. A dedicated cross-lesson history and filtering flow needs an explicit use case (proposed ID `UC-STU-010`). |
| Requirement | `FR-STU-007`; proposed `FR-STU-010` | Preserve task behavior; define the Student's owned Quiz history and its filters as a new requirement (proposed ID `FR-STU-010`). |
| Business Rules | `BR-001`, `BR-016`, and approved CR-007 §5 | Keep history restricted to the authenticated Student; use existing score bands without adding cutoffs; preserve append-only attempts. |
| API | New `GET /api/v1/student/quiz-attempts` collection; existing `POST /api/v1/student/quizzes/{quizId}/attempts` and `GET /api/v1/student/quiz-attempts/{attemptId}` | The R3 API specification has no Quiz endpoints. Preserve existing submission/result behavior from CR-007 and add a student-owned list endpoint with lesson, date, and classification filters. |
| Screen | `SCR-STU-006` / Student navigation; proposed `SCR-STU-009`, `/sinh-vien/lich-su-quiz` | Add a dedicated history screen and menu link; remove the history section from lesson detail while keeping quiz entry and existing result navigation. |
| Data | Approved CR-007 `QuizAttempt` | No schema or data migration. Existing attempts remain unchanged and readable by their owning Student. |
| AI / Architecture | N/A | No AI or architecture changes. |

## 4. Current Baseline Behavior

The active R3 Sitemap defines Student screens `SCR-STU-001` through `SCR-STU-008` and has no Quiz history screen. The user-approved CR-007 extension introduced published lessons, quizzes, durable per-attempt history, and owner-restricted result/history reads. In the current application, attempt history appears on each lesson detail page; the result detail route is `/sinh-vien/bai-hoc/{lessonId}/ket-qua/{attemptId}`. No endpoint lists attempts across lessons or accepts the requested filters.

## 5. Proposed Behavior

1. Add `/sinh-vien/lich-su-quiz` and a `Lịch sử Quiz` link to the Student `Học tập` menu.
2. Show all Quiz attempts belonging to the authenticated Student, newest first. Each item shows lesson name, attempt number for that lesson's Quiz, submitted time, score, and `Xem kết quả` linking to the existing result route.
   The lesson filter options come from that Student's complete Quiz history, including attempts for lessons that are no longer published, and do not shrink when another filter is active.
3. Add filters for lesson, submitted date range, and score classification, plus a `Xóa bộ lọc` action that restores the unfiltered list. Date filtering applies to `submittedAt`; classification reuses the established `BR-016` score bands without introducing new thresholds.
4. The backend list endpoint derives ownership from the authenticated Student and applies filters server-side. Attempt number is computed from the stored attempts for that Student and Quiz; no attempt data is rewritten.
5. Remove the history section from lesson detail. Keep lesson content, Quiz submission/retries, all stored attempts, the existing result page, and its ownership check unchanged.
6. Show a helpful empty state when the Student has no attempts, and a distinct no-results state when active filters match none. Keep the list usable on narrow screens without horizontal page scrolling.

## 6. Why Existing Baseline Cannot Satisfy the Request

The active Sitemap and API Specification do not define a Student Quiz-history screen or a collection endpoint for Quiz attempts. Existing per-lesson history cannot provide one filtered, newest-first list across lessons without changing API/UI behavior. Reusing or changing the result-detail endpoint would break its existing single-attempt contract; a separate list route is required.

## 7. Impact Analysis

### Requirements / Use Cases

- Add a Student flow to review and filter their own Quiz attempts.
- Keep the existing Quiz submission/result flow and task completion behavior unchanged.

### Business Rules

- Enforce Student ownership on every returned attempt (`BR-001` and CR-007 ownership semantics).
- Reuse the existing score classification bands (`BR-016`); do not add new thresholds.
- Keep attempts append-only and preserve retry records (CR-007).

### API

- Add a typed, authenticated collection response containing attempt ID, lesson ID/name, attempt number, submitted timestamp, score, classification, and the complete owned-history lesson options used by the filter.
- Accept optional lesson, `submittedFrom`, `submittedTo`, and classification filters; order by `submittedAt` descending.
- Keep submission and result-detail routes unchanged; regenerate the shared API contract after approval.

### UI / Wireframe

- Add the history screen to the Student menu and Sitemap.
- Remove the inline history list from lesson detail and specify the dedicated page, filter controls, clear action, empty states, and responsive list.
- Keep the existing `Xem kết quả` destination unchanged.

### Database

- No migration and no deletion/update of stored attempts. Attempt number is derived at read time.

### AI

- No change.

### Tests

- API: authenticated Student ownership, newest-first ordering, each filter independently and in combination, inclusive date range behavior, and attempt numbering across retries.
- Web: menu route, list rows/link targets, applying and clearing filters, no-attempt and no-match states, and absence of the inline section on lesson detail.
- E2E: navigate from the learning menu to history, filter attempts, open a result, and confirm the result page remains available.

### Existing Documentation

- After approval, update the relevant requirements/use-case, API Specification, Sitemap, Wireframe, and test artifacts. Do not edit frozen baseline files as part of this proposal.

## 8. Risks

If approved:

- A list endpoint can grow with a Student's attempt history; the implementation must keep the database query scoped by `studentId` and avoid loading answer-review JSON for list rows.
- Attempt numbering must be calculated over all attempts for that Student and Quiz, not only the filtered result page, so filters do not renumber attempts.

If rejected:

- Quiz history remains available only within each lesson detail page, without cross-lesson filters.

## 9. Proposed Downstream Updates

- [x] SRS / requirement mapping
- [x] Use Case Specification
- [ ] Business Rules (reuse existing score/ownership rules; update cross-reference if needed)
- [ ] Use Case Diagram
- [x] API Specification
- [x] UI Sitemap
- [x] Wireframe Specification
- [ ] Architecture
- [ ] Database Design
- [x] Test artifacts
- [ ] Other

This list records likely impact only; this proposal does not modify those artifacts.

## 10. Implementation Hold

**Affected implementation status:** APPROVED FOR IMPLEMENTATION WITHIN CP-012 SCOPE

Implement only the new history screen, navigation entry, and list API described here. Existing Quiz data and current flows remain unchanged.

## 11. Decision

**Decision:** APPROVED FOR IMPLEMENTATION  
**Reviewer:** User  
**Decision Date:** 2026-12-22  
**Notes:** User approved CP-012 in conversation. Frozen baseline files remain unchanged.
