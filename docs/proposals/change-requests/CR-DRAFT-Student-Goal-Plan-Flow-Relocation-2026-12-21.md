# CR Draft — Move Study Plan Generation to the Student Goal Screen

**Status:** Approved by user in conversation on 2026-12-21; implementation authorized within this proposal's scope. Frozen baseline files remain unchanged.

## 1. Decision requested

Move the existing study plan generation flow from **Kế hoạch học tập** (`SCR-STU-005`) to **Mục tiêu & khả năng học** (`SCR-STU-003`). On the goal screen, place **Mục tiêu hiện tại** and the plan-generation block in two balanced columns with an even gap; stack the columns on narrow screens. After a successfully validated goal, update both blocks in place. Keep the existing generation, preview, confirmation, and apply behavior with its loading and error states. After a plan is applied, navigate to **Kế hoạch học tập** to view it. Keep the current-plan display and task list there, and remove the generation block from that screen.

## 1.1. Approaches considered

- **Move the complete generation flow to the goal screen (recommended):** keep generation, preview, confirmation, and apply together; then navigate to the plan screen after apply. This matches the requested two-screen responsibilities without splitting temporary state across routes.
- **Move only the goal summary and AI button:** keep preview and apply on the plan screen. This splits one action across routes and leaves part of the generation block on the screen the request says to clear.
- **Show the generation flow on both screens:** rejected because the request explicitly removes the block from the plan screen and duplicate entry points would make the flow less clear.

## 2. Reason for proposal

The requested interaction changes which screen owns plan generation and application. The active R3 wireframes assign goal validation to `SCR-STU-003` and generation, preview, apply, and current-plan display to `SCR-STU-005`. The change therefore alters observable screen behavior and navigation, so it needs approval before implementation.

## 3. Affected baseline references

| Area | Active reference | Impact |
|---|---|---|
| Requirements | `FR-STU-003`, `FR-STU-005`, `FR-STU-006` in `SRS_v1.6_baseline_final.md` | Keep goal validation and AI generation/apply rules; change the screen location and post-apply navigation. |
| Use cases | `UC-STU-003`, `UC-STU-005`, `UC-STU-006` in `Use_Case_Specification_v1.2_baseline_rev1.md` | Goal confirmation stays temporary; move the generation/preview/apply interaction to the goal screen and return to the plan screen after apply. |
| Business rules | `BR-005`, `BR-037` in `Business_Rules_v1.4_baseline_rev1.md` | Apply-time validation, goal provenance, and goal/time/deadline validation remain unchanged. |
| API | `API-STU-CONTEXT-001`, `API-STU-PLAN-001`, `API-STU-PLAN-002`, `API-STU-PLAN-003` in `API_Specification_v1.5_baseline_final.md` | No route, request, response, error, or authorization contract changes. Existing validation, generation, apply, and current-plan APIs are reused. |
| Screens | `SCR-STU-003`, `SCR-STU-005` in `Wireframe_Screen_Specification_v1.1_baseline_final.md` and `UI_Sitemap_v1.1_baseline.md` | Change screen ownership of the generation workflow; retain the current plan display on `SCR-STU-005`. |
| Data | `DATA-REQ-005`, `DATA-REQ-006`, `DATA-REQ-013` | No new entity or persistence requirement. A validated goal remains temporary until included in an applied `StudyPlan`. |

## 4. Current behavior

1. `SCR-STU-003` shows a goal form and an optional current-plan summary. Submitting calls `API-STU-CONTEXT-001`, stores the normalized context as a temporary browser draft, and navigates to `SCR-STU-005`.
2. `SCR-STU-005` displays the generation block when a validated draft or eligible current-plan context is available. The AI button opens a preview in place; applying it refreshes the displayed current plan. The current implementation does not navigate after generation or apply.
3. The active wireframe specifies `SCR-STU-003` for goal entry and `SCR-STU-005` for generation, preview, apply, and current-plan display.

## 5. Proposed behavior

1. Show the current goal/context block and plan-generation block side by side on `SCR-STU-003`, with matching width and spacing; stack them on narrow screens.
2. If a current plan exists, load its goal context through `API-STU-PLAN-003` and keep the generation block visible after a page reload. If there is no current goal or successfully validated temporary context, do not offer generation from missing context.
3. After `API-STU-CONTEXT-001` succeeds, stay on `SCR-STU-003` and immediately show the returned normalized goal, available minutes, and deadline in both blocks. Treat the new values as validated temporary context, not as an applied `StudyPlan`; do not show stale plan metadata as belonging to the new goal or add a goal entity/persistence endpoint.
4. Keep the AI generate button's loading/error behavior and the existing preview, confirmation, rejection, and apply flow. Route generation and apply requests through the existing API client to the same endpoints.
5. After apply succeeds, navigate to `SCR-STU-005`, where the existing current-plan and task display shows the saved plan. Remove the generation block from `SCR-STU-005`.
6. Preserve all existing backend validation, AI eligibility, ownership, preview, apply-time validation, and persistence behavior.

## 6. Implementation impact

- Move/reuse the existing generation flow and its preview/apply state on `SCR-STU-003`.
- Keep `StudyContextForm` validation and temporary-context semantics; update its success path to refresh the paired blocks without navigating away.
- Hydrate the generation block from the current-plan query after reload and invalidate/refetch current-plan data after apply.
- Keep `SCR-STU-005` current-plan summary, task list, and related navigation; remove only its generation UI.
- Add/update frontend tests for validated-context display, current-plan hydration after reload, responsive two-column/stacked layout, generation loading/error states, apply navigation, and unchanged plan display.
- Verify the goal-save → page state update → plan-page display path. A live AI-runtime request is excluded while the AI runtime is unavailable; API errors and UI state can still be covered without claiming live AI generation passed.
- No API, database, generated contract, dependency, or baseline-file changes are proposed.

## 7. Compatibility and data safety

No persisted data is migrated, deleted, or newly exposed. The goal-validation endpoint remains non-persistent. Existing `StudyPlan` and `StudyTask` data and API contracts remain unchanged. Navigation after successful apply is an intentional observable change in the web UI only.

## 8. Approval record

| Reviewer | Decision | Date | Notes |
|---|---|---|---|
| User | Approved in conversation | 2026-12-21 | Post-apply destination is `SCR-STU-005`; implementation is limited to this proposal's scope. |
