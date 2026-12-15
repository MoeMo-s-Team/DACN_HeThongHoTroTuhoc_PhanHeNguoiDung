# CP-009 — Teacher student search and AI result navigation

**Status:** APPROVED FOR IMPLEMENTATION  
**Date:** 2026-12-15  
**Approver:** Requesting project owner, conversation approval.  
**Approval evidence:** After reviewing the preceding eight-row proposal, the user instructed: “triển khai dự án theo kế hoạch đề ra ở trên, việc kiểm thử trên giao diện để tôi, còn ở backend bạn hãy tiến hành kiểm thử”. This records the user's approval; it is not agent approval or a modification of frozen artifacts.

## Current behavior and reason for change

R3 `DACN-REQ-UC-BL-2026-10-26-R3` exposes the complete class roster with backend-calculated metrics and a five-section AI analysis. The current roster has no search/filter/sort controls. Analysis student names are plain text, recommendations are bullet items, and sections need clearer separation. Teachers need to locate students needing support and inspect the data behind an analysis quickly.

## Traceability and impact

| Source | Affected behavior |
| --- | --- |
| `UC-TEA-002`, `FR-TEA-002`, `SCR-TEA-003/004` | Search/filter/sort roster; open existing read-only student detail. |
| `FR-TEA-004`, `BR-002/019/026/027/034/038` | Preserve backend attention flags, metric/null semantics, current-plan selection and resource authorization. |
| `UC-TEA-005/006`, `FR-TEA-005/006`, `SCR-TEA-005` | Improve the existing five analysis sections; link validated student references; show recommendation cards. |
| `API-TEA-STUDENT-001/002`, `API-TEA-DASH-001` | Consume existing authorized roster/dashboard/detail endpoints; no API changes. |
| `API-TEA-ANALYSIS-001`, `API-TEA-REPORT-001`, `UC-TEA-007`, `FR-TEA-007` | Preserve result shape, one analysis attempt and saving via `analysisRef`. |
| Global UI Design System — Editorial Tech | Square cards, thin borders, existing tokens, separate system data and AI result. |

## Approved behavior

1. Add partial-name search, ignoring case and Vietnamese accents (including Đ/đ), trimming/collapsing whitespace for matching. Never send search names in API requests.
2. Add independent “Cần chú ý” and “Có nhiệm vụ quá hạn” checkboxes, combined with AND and with the name search. Use API `needsAttention` unchanged; overdue means API `overdueTaskCount > 0`. No client-side threshold or metric calculation.
3. Add score and completion ascending/descending options, plus the original API order as default. Null values always sort last. Ties use Vietnamese full-name order, then opaque student ID. Sorting must not mutate query data.
4. Persist roster controls in page search parameters (`q`, `attention`, `overdue`, `sort`) so browser Back restores the selection after detail navigation. These are frontend parameters only. Ignore invalid sort values, retain unrelated parameters, and provide a clear/reset action. Display visible and total counts, distinct empty-class/no-match messages, labels and keyboard focus.
5. Keep the five sections: summary, weak topics, progress issues, attention groups, recommendations. Give each an explicit heading and bordered region; use responsive square recommendation cards containing only title and description. No automatic actions, generated extra fields or new routes/screens.
6. Link student names in progress issues and attention groups only when the ID occurs in the current class roster obtained through `API-TEA-STUDENT-001`. Encode opaque route IDs. Never guess an ID from a name. Display unknown references as plain text with an unavailable-detail indication. Roster loading/failure must not prevent analysis/save; show contextual loading/error/retry for name resolution and allow safe non-linked fallback.
7. Preserve backend checks on every detail request. Looking up names must not trigger AI. Do not extend history UI, change snapshots, metrics, contracts, prompts, runtime configuration, CP-004 or CP-005/006/007 detail behavior.

## Verification ownership

- Project owner performs manual/browser UI acceptance. Do not run browser UI tests or Playwright in this task.
- Agent verifies pure display-selection functions without rendering UI, backend unit tests and real PostgreSQL integration tests, plus baseline integrity, lint, typecheck and build.
- Backend coverage includes authoritative attention flags/null metrics, roster identity consistency, own-class detail access, foreign-class denial, analysis references and save/history regression. External inference is mocked by the existing integration boundary; no GPU/profile approval is implied.
- No schema migration or dependency is required. If implementation discovers an API change is necessary, stop that affected extension and submit a separate change rather than expanding this approval.

## Acceptance

Searching/filtering/sorting compose without losing N/A semantics; class navigation stays scoped; analysis remains readable when roster lookup fails; only known class members become links; recommendations remain advisory; existing analysis/save/error behavior remains intact. Manual UI acceptance is pending the owner's testing, even when technical checks pass.
