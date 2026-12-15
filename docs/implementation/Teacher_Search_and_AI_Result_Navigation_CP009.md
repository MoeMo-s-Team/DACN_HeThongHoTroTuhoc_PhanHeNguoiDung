# Teacher search and AI result navigation — CP-009 handoff

**Date:** 2026-12-15  
**Branch:** `feature/My/teacher-ai-analysis`  
**Implementation:** Applied in the existing checkout; browser/manual acceptance remains pending with the owner. Repository-wide backend gates have the failures documented below.

## Assigned work and authorization

Implement the owner-approved roster search/filter/sort and clearer AI result sections, safe student detail links and recommendation cards. The user reserved testing on the interface and instructed the agent to test the backend. Scope and conversation approval are recorded in [CP-009](../proposals/change-requests/CP-009-teacher-student-search-and-analysis-navigation.md); execution followed the [independently reviewed plan](../superpowers/plans/2026-12-15-teacher-student-search-and-analysis-navigation.md).

Traceability: `UC-TEA-002/005/006/007`, `FR-TEA-002/004/005/006/007`, `BR-002/019/026/027/034/038`, `SCR-TEA-003/004/005`, `API-TEA-STUDENT-001/002`, `API-TEA-DASH-001`, `API-TEA-ANALYSIS-001`, `API-TEA-REPORT-001`.

## Changes and important files

| File | Responsibility / change |
| --- | --- |
| `apps/web/app/giao-vien/student-list-controls.ts` (new) | Vietnamese accent/case-insensitive name selection, conjunctive filters, null-last stable metric sorting, URL parse/patch/reset. Uses backend flags and values without recalculating business metrics. |
| `apps/web/app/giao-vien/student-list-controls.test.tsx` (new) | Node-only pure function regression tests; no UI rendering or browser interaction. Includes rapid successive URL patch composition. |
| `apps/web/app/giao-vien/lop-hoc/[classId]/sinh-vien/class-students.tsx` | Labeled search, attention/overdue checkboxes, four metric sort options, reset, visible/total counts and separate no-match state. Immediate local control state and synchronous client URL replacement prevent losing rapid edits. |
| `apps/web/app/giao-vien/lop-hoc/[classId]/sinh-vien/page.tsx` | Suspense for search-param consumer; class-keyed list component. |
| `apps/web/app/giao-vien/analysis-student-reference.ts` (new) | Creates encoded detail paths only for an ID found in the authorized roster for the same class. |
| `apps/web/app/giao-vien/analysis-student-reference.test.tsx` (new) | Pure tests for unknown references, cross-class mismatch, missing roster, duplicate names, unflagged members and opaque ID encoding. |
| `apps/web/app/giao-vien/lop-hoc/[classId]/phan-tich-ai/class-analysis.tsx` | Distinct five result sections, advisory recommendation cards and student links resolved through an independent existing roster query. Lookup errors do not disable analysis/save; unknown/pending/error references remain plain text with an unavailable-link indication. |
| `apps/web/app/giao-vien/teacher-ui.test.tsx` | Only its existing navigation mock was adapted to provide pathname/search hooks; the UI suite was not executed. |
| `apps/api/test/teacher.integration-spec.ts` | Added five regression cases (including parameterized security cases) covering roster identities/nulls, matching detail resources, overdue versus attention thresholds, pre-rounding score evaluation, and authentication/role/assignment/ACTIVE checks. No production backend change. |

Existing dirty work was retained; no dependencies, migration, API contract, prompt/model/profile, history screen or frozen baseline artifact was changed by CP-009. The existing class-keyed analysis page is preserved. No commit, push, deployment or service restart was performed.

## Verification

All results below were observed during this task on the existing working tree; existing failures were not suppressed.

| Check | Status and evidence |
| --- | --- |
| Pure selection/reference tests: `pnpm --filter @dacn/web exec vitest run app/giao-vien/student-list-controls.test.tsx app/giao-vien/analysis-student-reference.test.tsx` | **PASS — 17/17**. Helpers were introduced test-first. The rapid-patch regression was observed failing with lost query/attention, then passing after the correction. |
| `pnpm --filter @dacn/api test -- src/teacher/` | **PASS — 5 suites, 34/34 tests**. Initial service/analysis/report/history preflight also passed (4 suites, 22/22). |
| Focused PostgreSQL `test/teacher.integration-spec.ts` | **PASS — 30/30 tests**, including analysis/save/history and concurrent report save regression. |
| `pnpm --filter @dacn/api test` | **FAIL — 35 suites passed, 2 failed; 438 tests passed, 2 failed**. The two failures are outside CP-009 changes; details below. |
| `pnpm test:integration` | **FAIL — 10 suites passed, 1 failed; 93 tests passed, 2 failed**. Both failures are Student generation-apply concurrency transaction startup timeouts. |
| Isolated rerun `test/student-ai-apply-concurrency.integration-spec.ts` | **FAIL — 4 passed, 2 failed**, reproducing the same transaction-start failures outside Teacher. |
| `pnpm lint` | **PASS**, repeated after the final control-state correction. |
| `pnpm typecheck` | **PASS**, repeated after the final control-state correction. |
| `pnpm build` | **BLOCKED at Prisma generation**: Windows `EPERM` renaming the loaded query-engine DLL. No schema changes; existing running services were left running. |
| `pnpm exec turbo run build` using the existing generated Prisma client | **PASS — API and web build targets**, repeated after the final correction; Next.js compiled all routes successfully. This does not mean the root generation step passed. |
| WSL `sha256sum -c docs/baseline/BASELINE_MANIFEST.sha256` (the baseline gate's underlying command) | **FAIL — 12 raw checksums differ** because tracked LF artifacts are checked out as CRLF. |
| Read-only baseline diagnosis with Node SHA-256 and Git blobs | **PASS — all 12 LF-normalized working files and all 12 committed blobs match the manifest**. `git diff --name-only -- docs/baseline` is empty. No file or manifest was rewritten. |
| Browser/Playwright, rendered UI tests, root `pnpm test` / `pnpm test:e2e` | **NOT RUN**: interface testing is assigned to the owner. Backend unit/integration and non-rendering pure tests were run separately. |

The focused PostgreSQL invocations used `requireTestDatabaseUrl()` from `apps/api/prisma/test-database-url.ts`, which rejects a test database matching the development database, before starting Jest with the test URL. The normal integration runner deployed migrations to `dacn_test` first; no pending migrations existed. Existing inference mocks were used; no external model invocation was made.

## Review record and decisions

- Independent plan review (`reviewer`, `gpt-6-sol`, medium) approved the original plan after clarifying browser Back versus the detail breadcrumb and the explicit unavailable-link indication. Revision 2 was independently approved before its rapid-edit correction was executed.
- Independent code review identified one important issue: asynchronous URL-driven controlled inputs could drop fast edits. Fixed with immediate local control state, synchronous history replacement and patches against the current URL; regression observed RED then GREEN, followed by passing lint/typecheck/build. No other material review finding was returned.
- Browser Back restores list controls. The existing detail breadcrumb starts a default list view; no return URL behavior was added. Owner should test both paths separately.
- Work stayed in the current feature checkout because uncommitted Teacher changes are dependencies. No unrelated user changes were staged, reverted or moved.
- Root build fallback uses the existing generated Prisma client because no schema changed and the engine DLL is loaded by running processes. No process was stopped to force regeneration.

## Remaining backend/environment issues

1. `apps/api/src/ai/ai.config.spec.ts`: expected capacity config omits the already-present `teacherDevFlag: 'false'` field. CP-009 does not change that config or test.
2. `apps/api/src/student/student-learning-analysis.service.spec.ts`: the existing `getProgress` mock returns `undefined`, while the current Student service reads `.metrics`; its expected AI input also predates the progress context. CP-009 does not change Student analysis or that test.
3. `apps/api/test/student-ai-apply-concurrency.integration-spec.ts`: two generation-apply concurrency cases fail with Prisma “Unable to start a transaction in the given time,” including in isolated rerun. The lower-level cause was not established; do not label this suite or the full backend green. No Student transaction behavior was changed.
4. Raw baseline checksum verification and the root Prisma-generation build step remain blocked/failed as described above. Their successful read-only diagnosis/fallback is not a substitute claim that the original commands passed.

These findings are outside the approved CP-009 production change and are retained for follow-up rather than altering other ongoing work.

## Owner manual UI acceptance — PENDING

Open a class assigned to a Teacher and test these cases in the existing **Sinh viên** and **Phân tích AI** tabs. No browser/manual result below has been claimed as passed.

| Case | Expected result |
| --- | --- |
| Search Vietnamese names using accents/no accents, Đ/đ, different case and spaces; type rapidly | Correct partial-name matches; no lost input characters. |
| Toggle both filters rapidly and combine with a name | Both selections remain selected; rows satisfy all active conditions. A single overdue task qualifies for the overdue filter independently of attention. |
| Choose each score/completion ascending/descending option, including zero and N/A | Numeric ordering; N/A stays last; equal values have stable name/ID ordering. Default restores API order. |
| Search with no matches; open an empty class; clear controls | Distinct messages; visible/total counts update; clearing restores default controls and retains unrelated URL parameters. |
| Open student detail from a filtered list, then use browser Back | Previous list search/filter/sort selection restored. The in-page detail breadcrumb instead opens the default list. Direct detail entry works without prior controls. |
| Read a valid AI result | Five distinct sections; recommendations appear as separate square cards; system data and AI result remain visibly separate. |
| Select names in progress issues and attention groups, including identical names | Each known class-member ID opens its own authorized read-only detail. Membership is never guessed from a name. |
| Missing roster/lookup error or an unknown student reference in a controlled test response | Analysis/save remain available; unresolved references show “Chưa có liên kết chi tiết” without a link. Loading/error feedback and retry appear where appropriate. |
| Change class after an analysis | Class context/name lookup/results do not carry over from the previous class. |
| Save analysis, view save success, test expired reference | Existing explicit-save flow and expiry behavior remain intact. |
| Keyboard navigation and narrow viewport | Labels, focus, table access, links and cards remain usable and readable. |

## Final execution entry

Final Teacher domain-unit run: **PASS — 5 suites, 34/34 tests**. Pure helpers **17/17**, focused real-PostgreSQL Teacher integration **30/30**, lint/typecheck and API/web build targets passed. Independent review's important finding was fixed with a RED→GREEN regression. CP-009 implementation is handed off for owner UI acceptance; full-repository gate failures and their limits remain explicitly recorded above. No claim of full backend or manual UI acceptance is made.
