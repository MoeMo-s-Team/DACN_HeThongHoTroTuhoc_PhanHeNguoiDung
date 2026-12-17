# CP-010 — Student name and ID in saved Teacher reports

**Status:** APPROVED FOR IMPLEMENTATION  
**Date:** 2026-12-15  
**Approval:** The requesting project owner explicitly instructed: “trong bảng Chi tiết báo cáo phân tích AI tôi muốn sửa lại rằng có tên sinh viên lẫn mã định danh”. This records that instruction; the agent does not approve changes or revise frozen documents.

## Current and requested presentation

The report detail dialog currently shows only `studentId` in snapshot attention/progress entries and analysis progress issues/attention groups. Show `Full name (ID: studentId)` in those places, looking up names exclusively from that report's saved `inputSnapshot.needsAttentionStudents` and `inputSnapshot.progressWarnings`, which already contain `fullName` in current reports.

The identifier is the existing opaque `studentId`, not a newly invented enrollment code. Use exact ID matching; identical names must not merge different students. Missing names in older snapshots show `Tên chưa được lưu (ID: studentId)`. Missing identity values show `N/A`. Legacy free-text attention entries remain free text unless they exactly match a saved student ID.

## Traceability and impact

- `UC-TEA-008`, `FR-TEA-008`, `SCR-TEA-006`, `API-TEA-HISTORY-002` — presentation within the existing saved report detail dialog.
- `BR-002/019/030/045`, `OD-45` — keep class authorization, read-only history and analysis-time snapshot semantics.
- No API/schema/backend production change, live roster lookup, AI call, report rewrite, name guessing or new screen/action.
- Existing Editorial Tech typography/borders apply; names and full IDs can wrap in narrow dialogs.

## Implementation and verification

Add a pure snapshot identity label helper with tests for both snapshot name sources, unknown/legacy/malformed data, duplicate names and separate report isolation. Apply it to the four ID-only sections and exact legacy ID references. Run non-rendering helper tests, Teacher backend unit tests and real PostgreSQL history/save regression, plus lint/typecheck/web build. Owner retains browser/manual UI acceptance. Frozen baseline files remain untouched.

## Execution results — 2026-12-15

- Added `apps/web/app/giao-vien/report-student-labels.ts` and its pure tests; updated `class-history.tsx` to show saved names and full IDs with wrapping. Existing rendered-UI fixture/assertion updated to the new label; that suite was not run, respecting the owner's interface-testing ownership.
- Updated backend history unit fixture to retain a historical name despite a mocked newer roster name; strengthened the analysis → save → report integration assertion for persisted `studentId` and `fullName`. No production backend change.
- **PASS:** 8 new pure identity cases; 27 total non-rendering helper/config tests; 34 Teacher unit tests; 30 Teacher PostgreSQL integration tests using the guarded separate test database.
- **PASS:** root `pnpm lint`, root `pnpm typecheck`, `pnpm --filter @dacn/web build`; HTTP smoke check on the Teacher class route returned 200 after build with no missing-chunk error.
- **PASS:** scoped `git diff --check`; baseline diff is empty. Raw baseline checksum/full-project test gates were not repeated; previously documented unrelated failures remain outside this presentation change.
- **PENDING (owner):** open a saved report and confirm names plus full IDs in snapshot attention/progress rows and analysis progress/groups, including missing-name legacy reports and narrow viewport wrapping. No browser/UI acceptance claim is made.
