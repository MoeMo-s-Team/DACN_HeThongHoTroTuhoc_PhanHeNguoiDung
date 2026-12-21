# Student Quiz Topic Task Completion Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Complete the authenticated Student's TODO StudyTasks for a quiz Topic when the current aggregated Topic score is classified GOOD.

**Architecture:** Keep quiz submission as the transaction boundary. After the attempt is saved and current Topic mastery is computed, call a transaction-aware method on the existing `StudentTasksService`; that service owns the shared task and plan state rules used by manual status changes. Do not change API response shapes, add persistence, or add score rules.

**Tech Stack:** NestJS, TypeScript, Prisma/PostgreSQL, Jest, Supertest.

**Spec:** `docs/proposals/change-requests/CR-DRAFT-Student-Quiz-Good-Score-Completes-Topic-Tasks-2026-12-21.md` (approved by the user on 2026-12-21)

## Global Constraints

- Classify the aggregated Topic mastery score through existing `classifyAssessmentScore`; `GOOD` remains score >= 80.
- Match `StudyTask.topicId` to the submitted quiz lesson's `Topic.id` and scope changes to the authenticated Student's current plan.
- Change only matching `TODO` tasks; set `completedAt` once and preserve timestamps for already completed tasks.
- Update quiz attempt, StudyTask state, and resulting StudyPlan state atomically.
- Keep manual task completion/undo, existing quiz response shape, and all AI flows unchanged.
- Progress remains derived from StudyTask state through existing `calculateProgress`.

## Review Focus

- **Exact 80 boundary versus just below 80:** only 80 classifies GOOD; pin exactly `80` and `79.99` with Decimal unit fixtures in the quiz service tests.
- **Wrong Topic, Student, or archived plan:** no unrelated task changes; cover current-plan and ownership filters in task unit and API integration tests.
- **Quiz retake after an earlier GOOD score:** a new attempt is stored, while already completed tasks keep their original `completedAt`; cover in PostgreSQL integration.
- **Manual undo followed by another GOOD attempt:** the new attempt may complete the TODO task again; cover in PostgreSQL integration.
- **Concurrent manual undo/quiz completion or a later transaction failure:** task/plan state stays consistent and a failed completion rolls back the attempt; cover transaction behavior in PostgreSQL integration.

---

### Task 1: Share task transition rules with a transaction-aware Topic completion method

**Files:**
- Modify: `apps/api/src/student/student-tasks.service.ts`
- Test: `apps/api/src/student/student-tasks.service.spec.ts`

**Interfaces:**
- Produces: `completeTasksForTopic(tx: Prisma.TransactionClient, studentId: string, topicId: string): Promise<void>` on `StudentTasksService`. It uses the caller's transaction, selects only the Student's ACTIVE/COMPLETED plan, and completes only matching TODO tasks.
- Existing `updateStatus(user, taskId, status)` remains the manual API entry point and uses the same internal status/completedAt and plan lifecycle rules.

- [x] **Step 1: Add failing unit tests**

Add tests proving the new method completes only TODO tasks for the requested Topic in the Student's current plan, preserves an existing completed task's `completedAt`, does nothing without a current plan or matching task, and derives `COMPLETED` only when all plan tasks are complete. Keep the existing complete/undo and serialization-retry unit tests as regression coverage.

- [x] **Step 2: Run the focused task service tests and confirm the new cases fail**

Run: `pnpm --filter @dacn/api exec jest --runInBand --runTestsByPath src/student/student-tasks.service.spec.ts`

Expected: the new method tests fail because the transaction-aware method is not implemented; existing tests pass.

- [x] **Step 3: Implement the transaction-aware method and share state transition logic**

Use the existing task service, not a new service or endpoint. Refactor only enough for the manual update and Topic completion path to share status, `completedAt`, plan lifecycle, and retry-safe transaction behavior. Do not start a nested transaction from the new method.

- [x] **Step 4: Re-run the focused task service tests**

Run: `pnpm --filter @dacn/api exec jest --runInBand --runTestsByPath src/student/student-tasks.service.spec.ts`

Expected: PASS, including unchanged manual completion/undo behavior and the new Topic-scoped method cases.

### Task 2: Trigger Topic task completion from the successful quiz transaction

**Files:**
- Modify: `apps/api/src/student/student-lessons.service.ts`
- Modify: `apps/api/src/student/student-lessons.service.spec.ts`
- Modify: `apps/api/test/student-tasks.integration-spec.ts`

**Interfaces:**
- Consumes: `StudentTasksService.completeTasksForTopic(tx, studentId, topicId)` from Task 1.
- `StudentLessonsService` continues returning the existing quiz attempt response and `topicMastery` data.

- [x] **Step 1: Add failing quiz service and PostgreSQL integration tests**

In unit tests, assert a GOOD aggregated Topic score invokes task completion with the same transaction, authenticated Student ID, and exact Topic ID; score `79.99` does not invoke it while `80` does; and task completion failure rejects the quiz transaction. In `student-tasks.integration-spec.ts`, add Lesson/Quiz fixtures and assert: a score of 80 completes only matching current-plan tasks; a score below 80 leaves TODO tasks unchanged; another Student, another Topic, and archived-plan tasks remain unchanged; repeated attempts do not rewrite `completedAt`; undo then a later GOOD attempt completes that task again; progress reads reflect the task changes; concurrent manual undo and GOOD quiz submission leave task/plan status and progress consistent; and failure updating the plan rolls back both the attempt and tasks. Before existing `beforeAll` fixture cleanup deletes the quiz Topic, delete stale attempts by quiz ID, then Quiz and Lesson; retain the existing task/plan cleanup before Topic and Student cleanup. Reset attempt history and task/plan state before each integration case. Create any other-Topic task only inside its test and remove it there so existing tests keep their exact three-task fixture. In `afterAll`, delete QuizAttempt, Quiz, StudyTask, StudyPlan, Lesson, Topic, then Student fixtures in foreign-key-safe order.

- [x] **Step 2: Run focused unit and integration tests and confirm the new behavior fails**

Run: `pnpm --filter @dacn/api exec jest --runInBand --runTestsByPath src/student/student-lessons.service.spec.ts`

Run: `pnpm test:integration`

Expected: the new quiz/task assertions fail because quiz submission does not yet call the task transition method; pre-existing tests pass.

- [x] **Step 3: Integrate completion after the new attempt and Topic mastery are computed**

Inject the already registered `StudentTasksService` into `StudentLessonsService`. Inside the existing quiz transaction, classify the exact aggregated Topic score with `classifyAssessmentScore`; on GOOD call the transaction-aware method with the quiz lesson Topic ID. Run the whole quiz transaction at `Serializable` isolation with the same bounded three-attempt `P2034` retry pattern as manual task updates, preserving the Student row lock. Each retry must rerun the attempt insert and task transition together so a failed attempt cannot leave task changes behind. Keep API DTOs and quiz response fields unchanged.

- [x] **Step 4: Run focused unit and PostgreSQL integration tests**

Run: `pnpm --filter @dacn/api exec jest --runInBand --runTestsByPath src/student/student-tasks.service.spec.ts src/student/student-lessons.service.spec.ts`

Run: `pnpm test:integration`

Expected: PASS. Integration assertions show the attempt and task/plan state commit together, and `GET /student/progress` and the task list expose the updated derived progress.

### Task 3: Run repository verification gates

**Files:** No additional source files.

- [x] Run `pnpm verify:baseline` and confirm PASS.
- [x] Run `pnpm lint` and confirm PASS.
- [x] Run `pnpm typecheck` and confirm PASS.
- [x] Run `pnpm test` and confirm PASS.
- [x] Run `pnpm test:integration` and confirm PASS.
- [x] Run `pnpm build` and confirm PASS.
- [x] Run `rtk git diff --check` and confirm no whitespace errors.

No AI runtime test is needed; this change does not call or modify AI.
