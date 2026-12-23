# CP-011 Practice Recommendations Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Teacher authors topic practice with lesson, PDF, instructions and single/multiple answer quizzes; students receive, practice, submit and self-confirm.

**Architecture:** Add a Practice module in NestJS with transactional recommendation/attachment/attempt persistence. Preserve original AI/report, Lesson quizzes, StudyPlan and mastery. Next.js clients call the new authenticated REST endpoints and share preview/rendering components.

**Tech Stack:** NestJS, Prisma/PostgreSQL, Swagger-generated contracts, Next.js, TanStack Query, Jest and PostgreSQL integration.

**Spec:** `docs/proposals/change-requests/CP-011-teacher-topic-practice-recommendations.md`, owner explicitly authorized implementation in this conversation.

## Global Constraints

- Frozen baseline read-only, `/api/v1`, current JWT/AuthGuard, UTC timestamps, backend-owned authorization/validation/scoring and human confirmation before publish.
- Trace `FR/UC-TEA-002/005/006/007/008`, `BR-001/002/007/012/019/038/045`, `SCR-TEA-004/005/006`, `SCR-STU-001`, CR-007/008 and ADR-CONTRACT-001. CP-011 authorizes new practice endpoints/screens; original score, plan/task and report behavior remains authoritative.
- Branch `feat/teacher-practice-assignments` is the owner's selected feature branch; work in this checkout. Respect existing untracked CP-011. CodeGraph has no index; RTK unavailable, use direct searches/commands.
- Parent executes tightly coupled implementation; fresh reviewer (`reviewer`, gpt-6-sol, medium, read-only) reviews plan and code. Implementer role exposes medium effort while project requires high, so no implementation delegation with altered routing.
- Backend verification automated; user explicitly owns interface acceptance. Skip browser/UI rendering tests, report that limit. Run lint/typecheck/build and backend unit/integration gates.

## Decisions completing the approved design

- A+B and custom quizzes are in scope, including Student receiving panel. One recipient/Topic per recommendation; one optional published Lesson and one optional PDF, max 10 MiB stored as Bytes in a separate attachment table. Downloads authorized and delivered as attachment through API.
- States DRAFT/READY/PUBLISHED. Content, recipient, lesson and quiz editable only DRAFT. READY can return DRAFT. PUBLISHED content immutable; schedule can change until self-confirmed. `completedAt` distinct from publish state. No revocation/delete endpoints.
- Teacher owns record and must currently own class. Teacher can read historical metadata after recipient leaves class, but mutation/download needs active STUDENT membership. Student access requires own recipient ID, PUBLISHED, active membership and original Teacher still assigned. Author assignment/recipient changes immediately revoke access.
- Defaults 30 min or selected Lesson's expectedMinutes, target calendar date today +7 days. Teacher edits override automatic suggestions. targetDate is YYYY-MM-DD calendar date; timestamp fields ISO/UTC. Resource catalog supplies Lesson duration; frontend initializes the editable 30-minute/local-calendar-date suggestion and sends values for backend validation and persistence.
- Quiz modes NONE/LESSON/CUSTOM; CUSTOM may coexist with Lesson, PDF and instructions. Custom draft has title and up to 50 questions; each has stable ID, SINGLE/MULTIPLE, four A-D options, correctOptionIds, explanation. SINGLE exactly one; MULTIPLE two to four. Draft may be incomplete, publish validates completeness. Return answer-free question DTOs to Student before submission.
- Custom scoring all-or-nothing per question, equal weight, 0–100 to two decimals. Repeat attempts allowed; immutable attempts each have requestId for idempotency. Latest attempt ordered submittedAt then ID. Results scoped to student/recommendation. Custom scores do not feed CR-008 mastery. LESSON uses existing quiz route and latest attempt since publish, labeled as Lesson score.
- Create requires client requestId; replay returns same record for same owner/class/payload, conflicting payload 409. Edits use version optimistic locking; row locks serialize mutation/publish/complete/schedule/quiz. Recheck class, member, active student, Topic/Lesson/Quiz/report source in the transaction. Class/member row share locks protect authorization against concurrent reassignment/removal; lock recommendation before class to use consistent order, new create takes class/member locks. PDF metadata/content written atomically. Source AI uses persisted reportId + recommendationIndex, original Save occurs first, retry retains saved ID. No extra AI calls.
- Preview uses current form, shared question renderer and Teacher preview grading API that validates authoring payload without creating attempt or publishing. No Student answer key exposure. Missing draft fields can be displayed, incomplete quiz cannot grade/publish.
- Limits title 200, instructions 10000, prompt 2000, option 1000, explanation 3000, quiz title 200, requestId max100, q max200, page>=1 limit<=100, minutes 1..10080. Validate source report and index together. Student endpoints never return source snapshot or answer key; result DTO after own submission includes explanations.
- Configure JSON parser to 4 MiB in application bootstrap and matching practice HTTP fixture so a bounded 50-question draft fits, including UTF-8 and JSON escaping overhead. Regression fixtures cover 25-question payload exceeding previous 100 KiB default and maximum 50-question Unicode content exceeding 1 MiB. Field validation still applies independently; PDF uses its multipart limit.

## File map and interfaces

- Create `apps/api/src/practice/practice.dto.ts`: nested Swagger/validation DTOs, enum modes/statuses, queries, Teacher and Student views, attempt and resource DTOs.
- Create `practice-quiz.ts` and `.spec.ts`: `validateCustomQuiz(quiz, complete): void`, `gradeCustomQuiz(quiz, answers): { score, correctAnswers, totalQuestions, review }`, answer-free rendering, safe PDF validation, common validation errors.
- Create `practice.service.ts`: transactional Teacher CRUD, catalog/preview and publication, permissions, Student views/completion, PDF, custom attempts and result reads. Split resources and quiz service if size requires; shared access helper stays in practice directory.
- Create `practice.controller.ts`, `practice.module.ts`; register module in `apps/api/src/app.module.ts`. Teacher base `/teacher/classes/:classId`, Student base `/student/practice-recommendations`.
- Modify `apps/api/prisma/schema.prisma`, create additive migration `20261221000000_practice_recommendations`: recommendation foreign keys, attachment (one per record), immutable attempt, requestId/fingerprint/version indexes and JSON quiz. Foreign keys Restrict, attachment/attempt child cleanup Cascade only when test removes recommendation.
- Create `apps/api/test/practice.integration-spec.ts`: unique UUID fixture prefix and cleanup only own fixture; real HTTP/AuthGuard/PostgreSQL, all new endpoints. Keep separate guarded test DB.
- Modify `packages/contracts/openapi.json`, `packages/contracts/src/generated/openapi.ts` by generator only.
- Create shared web practice rendering, Teacher form/picker/list page and Student panel under existing app routes; modify Teacher class navigation, student detail Topic action, AI result action, Student dashboard and shared API download helper. Follow Editorial Tech and access patterns.

## Endpoint contract

All Teacher endpoints protected TEACHER and class assignment. All Student endpoints require STUDENT and recipient access. Error bodies existing `{code,message,details}`, invalid input400, forbidden403, missing404, state/version/replay conflicts409, size413 `FILE_TOO_LARGE`, invalidPDF400 `VALIDATION_ERROR`.

Teacher class base `/api/v1/teacher/classes/{classId}`:

| Method + suffix | Request | Response |
|---|---|---|
| GET `practice-resources` | topicId?, q?, hasQuiz?, page/limit | topics for selector + paged published Lesson metadata/course/topic/quiz count |
| GET `practice-resources/lessons/{lessonId}` | none | Lesson theory/example/practiceGuide + Quiz metadata |
| GET `practice-recommendations` | studentId?,topicId?,status?,q?,page/limit | paged Teacher summaries and metadata |
| POST `practice-recommendations` | requestId,studentId,topicId,title,instructions,lessonId?,selectedQuizId?,quizMode,customQuiz?,expectedMinutes,targetDate,sourceReportId?,recommendationIndex? | saved Teacher view incl version and attachment metadata |
| GET `practice-recommendations/{id}` | none | own Teacher view incl authoring Quiz + completion/latest score |
| PATCH `practice-recommendations/{id}` | version + full authoring fields, or version + status DRAFT/READY | saved Teacher view |
| PUT/DELETE `practice-recommendations/{id}/attachment` | multipart PDF / none | attachment metadata / updated record |
| GET `practice-recommendations/{id}/attachment` | none | attachment bytes and safe filename, nosniff/private-no-store |
| POST `practice-recommendations/{id}/publish` | version | published view, repeat same published returns it |
| PATCH `practice-recommendations/{id}/schedule` | version,expectedMinutes,targetDate | saved Teacher view |
| POST `practice-quiz-preview` | customQuiz,answers | grade, no persistence |

Student base `/api/v1/student/practice-recommendations`:

| Method + suffix | Request | Response |
|---|---|---|
| GET root | page/limit | own published paged list, Teacher name, no answer keys |
| GET `{id}` | none | own detail, answer-free customQuiz + attachment metadata |
| GET `{id}/attachment` | none | authorized PDF download |
| POST `{id}/complete` | none | stable completedAt, retries replay |
| POST `{id}/quiz-attempts` | requestId, answers[{questionId,optionIds}] | score/review/attemptId, replay same payload returns same attempt |
| GET `{id}/quiz-attempts` | page/limit | own attempt summaries |
| GET `{id}/quiz-attempts/{attemptId}` | none | own immutable result/review |

## Task 1 — Quiz/validation TDD

- [ ] Write `practice-quiz.spec.ts` with hand-computed SINGLE/MULTIPLE cases, missing/extra/duplicate/foreign IDs, exact four options, draft incomplete vs ready, student-safe serialization and PDF bounds/signature.
- [ ] Run `pnpm.cmd --filter @dacn/api test -- practice-quiz.spec.ts`, record expected feature-missing failure.
- [ ] Implement minimal pure functions and DTO shapes. Test example below must pass with 50 points; reversed answer order same result, missing B changes first answer to wrong.

```ts
const quiz = {title:'SQL', questions:[
 {id:'q1',type:'MULTIPLE',prompt:'Keys',options:[{id:'A',text:'a'},{id:'B',text:'b'},{id:'C',text:'c'},{id:'D',text:'d'}],correctOptionIds:['A','B'],explanation:'Two keys'},
 {id:'q2',type:'SINGLE',prompt:'Join',options:[{id:'A',text:'a'},{id:'B',text:'b'},{id:'C',text:'c'},{id:'D',text:'d'}],correctOptionIds:['C'],explanation:'C'}
]};
expect(gradeCustomQuiz(quiz,[{questionId:'q1',optionIds:['B','A']},{questionId:'q2',optionIds:['D']}]).score).toBe(50);
```

- [ ] Run narrow test green, verify immutable input and answer removal.

## Task 2 — Persistence and transactional HTTP TDD

- [ ] Write integration fixture and tests first. Missing POST currently404; correct expected creation201. Capture red before implementing routes.
- [ ] Add schema, migration and generate Prisma. Register Practice module and DTO routes, implement services by above contracts. Run migration only via guarded integration runner until verification supports applying dev additive migration.
- [ ] Integration sequence `create DRAFT -> attach PDF -> PATCH READY -> publish -> Student GET -> quiz submit -> complete`; assert quiz payload before submit omits correctOptionIds/explanation/source, own result has 50/100 on above fixture.
- [ ] Include Teacher/Student wrong roles, wrong class, other recipient, missing/expired AI report source, forged lesson/quiz/Topic, hidden Lesson, disabled/departed Student, changed Teacher, invalid date, immutable publication, version conflict, stable create replay/conflict, concurrent publish/complete/schedule and retry quiz.
- [ ] Validate PDF nonPDF/oversize/empty/foreign access and draft-only replacement; metadata responses omit bytes. End-to-end source flow first uses existing Save report then new create source reference; original report JSON equals preexisting snapshot after mutations.
- [ ] Read attempts independently per Student, ensure no StudyPlan/StudyTask/AssessmentResult or existing Lesson QuizAttempt changes during custom quiz/complete/preview. Existing LESSON score query uses correct student,quiz and publish time.
- [ ] Run `pnpm.cmd --filter @dacn/api test:integration` with protected separate test DB and narrow unit suite. Resolve failures before frontend.

## Task 3 — Contracts and UI

- [ ] Generate contracts `pnpm.cmd contracts:generate`, check `pnpm.cmd contracts:check`.
- [ ] Add Teacher tab/list/form with draft creation/editing/READY/publish confirmation/schedule controls, PDF attach/download, lesson search/filter/preview, question A-D editor/SINGLE-MULTIPLE guidance, current form preview + trial score and return preserves inputs. Local suggestions don't override edited times. Existing API client already supports FormData; add authenticated Blob helper using same auth failure handling.
- [ ] Add entry from each Student Topic and class AI recommendation, prefill selected IDs only when authoritative, preserve source reference. For AI result create save report first if needed, keep returned ID on partial failure and support multiple drafts from same report without repeat inference/history navigation.
- [ ] Teacher detail/READY records include Copy action. Copy plain text title, instructions, Topic, suggested minutes/date and absolute Lesson URL derived from browser origin + known Lesson route; file name may be listed but private attachment URL is not a shareable download. Clipboard success/failure is announced and manual text selection fallback available. Cover in owner's manual acceptance checklist.
- [ ] If report Save fails with `CONTEXT_INVALID_OR_EXPIRED`, keep every edited field/quiz/file selection, show explicit `Phân tích lại` and `Lưu thành đề xuất thủ công` actions. Re-analyze preserves form while obtaining new source; MANUAL fallback requires Teacher choice and clears report/index together. Other Save errors preserve inputs with retry. Existing report Save success followed by draft failure retries same reportId.
- [ ] Switching from CUSTOM to NONE/LESSON retains authored customQuiz in draft/session and restores it when switched back. Sending summary explicitly identifies chosen quiz mode and selected question count. Publish snapshot/API Student includes only chosen mode; inactive authored quiz remains Teacher-only draft data. Owner acceptance covers switching modes and expired-source/manual fallback.
- [ ] Add Student receiving panel, own detail, PDF/download/Lesson link, custom Quiz editor, submit/result/history, self-confirm. Query keys scoped by role/class/student and invalidate on mutation. No frontend grade or metric authority.
- [ ] Use existing styling, labels and React patterns. Owner manually tests UI. Run frontend lint/typecheck/build, skip renderer/browser test execution by explicit owner request.

## Task 4 — Review and verification

- [ ] Fresh independent code review, parent fixes findings and re-review as required, record evidence.
- [ ] `pnpm.cmd verify:baseline` (use WSL sha256sum on Windows when required), root `lint`, `typecheck`, `test` (backend automated; explain exclusion of renderer tests), `build`, `test:integration`, contracts check.
- [ ] Record unavailable/failed unrelated gates accurately, no completion claim for unverified UI. Inspect `git diff --check`, changed-file list and baseline diff.
- [ ] Provide concise results and exact files/paths to owner for UI acceptance. No merge/push/deployment requested.

## Review ledger

Plan Review Gate: **Approved**, independent `cp011_plan_review` reviewer, 2026-12-21. Initial findings (copy action, expired AI source fallback, inactive CUSTOM draft retention) were resolved and re-reviewed. Baseline narrow backend tests after regenerating stale Prisma Client: 3 suites / 15 tests passed. Parent execution follows the reviewed plan.

## Execution evidence (updated during work)

- Quiz TDD RED: missing practice-quiz module. GREEN: 8 hand-checked pure tests.
- HTTP TDD RED: new create endpoint returned404. GREEN: initial lifecycle/PDF/idempotency tests, then broader authorization/state/source/concurrency coverage added.
- Parser regression RED: valid long Quiz returned500 with original100KiB parser; Unicode50-question case still exceeded1MiB. Corrected bootstrap and HTTP fixture to4MiB, independently reviewed. DTO limits remain as specified.
- PASS backend unit test run: 42 suites, 449 tests. PASS root lint/typecheck. PASS initial root build and contracts check; final frontend corrections require final build/check.
- Full integration first run: 10 failures across existing seed Windows pnpm spawn and Student AI transaction timing, 95 passed. Rerun uses native pnpm.exe on PATH; result pending.
- Raw baseline verification: Windows sha256sum unavailable; WSL command ran and found12 CRLF checksum mismatches. Read-only LF-normalized comparison matched all12 manifest entries; `git diff -- docs/baseline` empty. Frozen files and manifest were not edited.
- Unrelated concurrent change `ai/app/schemas/release2/SHA256SUMS` observed after work began; excluded from CP-011 edits.

## Owner interface acceptance

Owner performs the browser/interface checks. No renderer/Playwright test execution is claimed.

1. Open class → Đề xuất luyện tập. Create a proposal with instructions, an existing Lesson, a PDF and CUSTOM Quiz together. Verify suggested minutes/date, edits surviving Lesson changes and draft reopen.
2. Search Lesson by title/description, filter with/without Quiz, read preview and choose/change/remove; inspect keyboard/dialog behavior on narrow viewport.
3. Create SINGLE and MULTIPLE questions, verify A–D controls, correct-answer selection and guidance beneath the prompt. Switch Quiz modes and back; authored questions must be preserved.
4. Preview the whole proposal, open Lesson through Teacher read-only content, test PDF, answer/chấm thử and return to editing. Preview must not send or count as a real attempt.
5. From fresh AI results open form directly, save report + draft, create additional proposals from same recommendation, and confirm switching forms before discarding edits. For expired context verify explicit re-analysis/manual-source path retaining inputs.
6. READY summary shows recipient, mode and question count; confirm send, copy content, inspect separate report/draft/PDF partial-failure feedback and schedule editing before Student completion.
7. Student Tổng quan → Đề xuất từ giáo viên. Read instructions, open Lesson/PDF, submit mixed Quiz, inspect result/history, retry and self-confirm. Teacher then sees self-confirm date and latest score.
8. Exercise loading/empty/error states and invalid authoring fields; owner reports visual/interaction findings separately from automated backend evidence.
