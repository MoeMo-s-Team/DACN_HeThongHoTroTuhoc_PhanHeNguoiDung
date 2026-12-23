# Teacher practice quiz attempt history

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Parent executes; reviewer is read-only gpt-6-sol/medium. Implementer role effort does not match root routing, so no implementation delegation.

**Goal:** Teacher sees every saved quiz attempt when a Student retakes practice, retaining the existing latest score.

**Architecture:** Add one authenticated read-only Teacher endpoint querying existing immutable attempt tables in a consistent RepeatableRead snapshot. Add a compact history component to Teacher recommendation detail. No DB writes/schema/migration, Student API, scoring, mastery, AI or route changes.

**Tech Stack:** NestJS/Prisma/PostgreSQL, Swagger/OpenAPI contracts, Next.js/TanStack Query, Jest HTTP integration.

**Spec:** CP-011 §12 records owner's direct implementation request. Preserve original CP-011 permissions/state and protected baseline. Trace UC/FR-TEA-002, SCR-TEA-004, BR-002/012/019/038 and the new CP-011 Teacher history endpoint.

## Global constraints

- Frozen baseline/manifest read-only; unrelated working changes remain untouched. Feature branch feat/teacher-practice-assignments; CodeGraph index absent (only .gitignore), RTK unavailable.
- API base /api/v1, AuthGuard, role/author/class authorization and timestamp ISOUTC unchanged. Teacher historical read after Student departure follows existing practiceRow class access; no Student access on Teacher endpoint.
- Summaries only: never return review, answer keys, fingerprints/requestId or AI source snapshot. Existing newest score behavior unchanged. Backend orders/assigns attempt numbers and serializes scores, no frontend grade/metric calculation.
- Owner still owns UI acceptance per CP-011§10 and excludes renderer/browser execution. Backend follows actual RED/GREEN integration TDD; run frontend lint/typecheck/build. No artificial UI helper tests.

## Tasks

1. Backend regression tests in apps/api/test/practice.integration-spec.ts: create/publish CUSTOM, submit50 and100 and identical new-requestId100, replay one request; Teacher history has exactly3 immutable rows, correct ordinal/count/score, old result preserved. Cover pagination and deterministic ties (same submittedAt with fixed IDs), max page overflow returning empty, invalid query400, unauthenticated401, Student403, wrong class/author403, reassigned Teacher403, departed Student historical read. A different recommendation's attempt must be excluded. LESSON fixture includes attempts before and since publish, other student and other quiz; only matching attempts since publication returned. DRAFT/READY/NONE empty. Run narrow new tests, expected404 before adding endpoint.
2. Add PracticeTeacherAttemptDto and PracticeTeacherAttemptListDto in practice.dto.ts. In PracticeAttemptsService add listForTeacher(user,classId,id,query), reusing practiceRow authorization. NONE/unpublished empty after auth. CUSTOM query recommendationId; LESSON query studentId,selectedQuizId,submittedAt>=publishedAt. Select only id/score/correctAnswers/totalQuestions/submittedAt, query count and rows in RepeatableRead, stable DESC submittedAt/id, backend attemptNumber=total-skip-index. Guard Prisma32-bit skip overflow with empty rows. Expose route via TeacherPracticeController using existing attempts provider. Run practice integration suite GREEN.
3. Generate contracts using pnpm contracts:generate then contracts:check; never hand edit generated files. Add apps/web/app/giao-vien/practice-attempt-history.tsx with generated DTO types and role/class/recommendation/page-scoped query key,5 rows/page, loading/error/retry/empty/pagination, read-only newest-first display. Render inside PracticeForm when existing record PUBLISHED and mode CUSTOM/LESSON. LESSON includes precise note that attempts belong to Student/Quiz since sending and may appear in multiple recommendations. Preserve latest score display and editable draft/preview behavior. UI uses existing Editorial Tech components/tokens; no new route/dialog or frontend grading.
4. Independent read-only code review. Verify baseline read-only, root lint/typecheck, full API unit tests, package builds (root generation may be locked by existing dev backend), contracts check. Run new/practice HTTP integration then applicable wider integration except unchanged isolated seed suite (previous full seed run passed); record unrelated Student AI concurrency timeouts if repeated. Browser/renderer/e2e not executed by owner instruction. Update execution evidence and manual acceptance checklist; no commit/push.

## Review focus

- A retake with identical answers but new requestId creates a distinct stored row; transport replay cannot inflate attempt count.
- Both modes filter correct Student/resource/time; LESSON is not falsely labelled recommendation-exclusive.
- No answer key/source/review data leaks through summary endpoint. Current authorization remains authoritative after reassignment/departure.
- Ordinals stay consistent across pages, ties and count/data snapshot; huge page values cannot produce Prisma500.
- Reading history never changes attempt rows, StudyPlan/mastery or completedAt. Previously saved attempts appear without backfill.

## Plan Review Gate

Approved by independent read-only `teacher_history_plan_review` on2026-12-22. No blocking findings.

## Execution evidence

- Backend TDD RED: after correcting a test-only implicit-any callback, the real CUSTOM history fixture failed expected200/got404 because Teacher history endpoint did not exist. GREEN: complete Practice integration suite12/12 passed. Added role-before-lookup regression expected403/got404 for a Student using an absent ID; explicit assertTeacher added before any record lookup. The wider integration rerun passed all12 Practice cases including this role regression.
- CUSTOM tests prove three distinct retakes50/100/100, including identical answers with new requestIds, replay without extra rows, old attempts unchanged, other recommendation isolation, exact six-field privacy projection, correct ordinals/time/pagination and safe huge page. LESSON tests prove Student/Quiz/publishedAt filters and deterministic equal-timestamp ordering. Permission tests include no token, Student, disabled Teacher, wrong class, other author, reassignment and historical access after recipient departure; DRAFT/READY/NONE empty.
- Existing immutable attempt persistence was reused; no schema/migration/backfill/data mutation introduced. Lesson history retains existing since-publish/shared-quiz meaning. Public DTO/controller/service and generated contracts updated. Student endpoints/scoring unchanged.
- Teacher UI adds five-row history with number/time/score/correct counts, loading/empty/error/retry/pagination. Manual refresh reloads both history and original Teacher recommendation view so latest score stays consistent. Published quiz records only; authoring and Student quiz player unaffected.
- `pnpm contracts:generate` and `pnpm contracts:check` passed. Root lint/typecheck passed. API unit42 suites/449 tests passed. `pnpm exec turbo run build` passed fresh API/Web compilation. Root build's Prisma generation was not repeated: schema/client unchanged and running development backend holds the Windows DLL (previously observed EPERM).
- Wider `pnpm test:integration --testPathIgnorePatterns=seed.integration-spec.ts`:10 suites passed/1 failed;99 tests passed/2 failed. Both failures reproduce the known Student AI Apply transaction-start timeout cases: `serializes simultaneous generation applies with the same reference and replays one persisted plan` and `rejects a simultaneous apply using the consumed reference with a different normalized payload`. No change to those transactions in this task. Unchanged isolated seed suite not rerun; prior9/9 seed result remains historical evidence only.
- Real authenticated read-only Teacher API smoke against an existing LESSON recommendation returned HTTP200; history total1 matched stored QuizAttempt count1. No Student data, token or raw answer review was printed. Temporary diagnostic removed.
- Native `pnpm verify:baseline` unavailable because sha256sum is absent on Windows. Fresh read-only LF-normalized comparison matched12/12 frozen hashes; no baseline diff/edits. `git diff --check` passed.
- Independent fresh read-only `teacher_history_code_review`: Approved, no blocking findings. Browser/renderer/e2e tests not executed per persisted owner exception; owner manual acceptance still pending. No commits, pushes or deployments.

## Owner interface acceptance

- [ ] Teacher→class→Đề xuất luyện tập→Xem chi tiết of a published CUSTOM quiz: history shows all old submissions, newest first, with attempt number/time/score/correct count.
- [ ] Student submits50 then100 then identical100 using Làm lại quiz: Teacher clicks Cập nhật lịch sử and sees three retained rows; latest score also updates. Network resend of same submission does not create a fourth row.
- [ ] More than5 submissions paginate correctly; earlier pages retain correct numbering. Empty/loading/error/retry states display clearly.
- [ ] A published LESSON quiz shows attempts for that Student/selected Quiz since sending, with the shared-quiz note; older/unrelated attempts do not appear.
- [ ] Draft/READY/Tự luyện records show no quiz-history panel. Other users/classes cannot read the Teacher endpoint. Existing PDF, publish, schedules and Student completion flows remain usable.
