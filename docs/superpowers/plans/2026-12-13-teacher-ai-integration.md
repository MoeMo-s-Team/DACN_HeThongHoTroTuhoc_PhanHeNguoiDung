# Teacher non-AI completion plan

## Goal and boundaries

Complete Teacher flows that do not require AI first: assigned class list, class dashboard's non-AI behavior, student roster/detail, and feedback submission. Scope: UC-TEA-001/002/003 and UC-FB-001; FR-TEA-001/002/003/004, FR-FB-001; API-TEA-CLASS-001, API-TEA-DASH-001, API-TEA-STUDENT-001/002, API-FB-001; SCR-TEA-001/002/003/004 and shared SCR-FB-001. Applicable rules include BR-002/009/012/017/018/019/023/026/027/034/038 and BR-013/014/031.

Use active R3 authority: SRS v1.6, Use Case Diagram v1.4 rev1, Business Rules v1.4 rev1, Use Case Specification v1.2 rev1, API Specification v1.5, UI Sitemap v1.1, Wireframe Screen Specification v1.1, Architecture/approved ADRs, plus `apps/api/AGENTS.md` and `apps/web/AGENTS.md`. Baseline files remain read-only.

**Deferred scope:** UC-TEA-005–008, SCR-TEA-005/006, AI analysis, saving generated AI reports, and AI report history. SCR-TEA-002 is complete for its non-AI dashboard content only; the baseline AI tab/CTA remains an explicit deferred gap for the later AI phase. Do not claim the full SCR-TEA-002 wireframe is complete.

## Current worktree cleanup

1. Before implementing or verifying, remove only AI-specific uncommitted changes: Teacher report-save DTO/service/provider/controller route and OpenAPI entries, plus AI-history-only UI/test changes. In mixed files, preserve non-AI Teacher updates and remove only the AI-specific hunks.
2. The 374 raw benchmark results, untracked six-task benchmark corpus/tools and benchmark-only documents have already been removed at the user's request. Do not recreate them in this phase.
3. Leave the five pre-existing `.idea` deletions untouched. Preserve all other unrelated user edits.

## Implementation steps

1. Apply `ui-ux-pro-max` to the frontend review/changes, with R3 Sitemap, Wireframe, and Global UI Design System as higher authority. Review existing diffs and trace each retained behavior to the non-AI requirements above.
2. Review the existing non-AI endpoint implementations in `apps/api/src/teacher/teacher.service.ts` (`getClasses`, `getDashboard`, `getStudents`, `getStudentDetail`) and their unit/integration coverage. Keep current endpoint behavior if it satisfies the traced R3 criteria; update only the related Teacher tests where the API response contract is already implemented. If this read-only comparison finds a backend behavior gap, stop and revise/re-review this plan before adding backend scope. Keep authorization, metrics, and business logic in NestJS; do not turn missing metrics into zero.
3. Complete the required loading, empty, forbidden/not-found, and retryable-error states and Teacher navigation for SCR-TEA-001–004. For SCR-TEA-002, omit AI-result behavior in this phase. The analysis tab/CTA is currently absent; record that gap and do not add a placeholder or analysis route. Leave the pre-existing SCR-TEA-006 history link/page untouched; do not extend its behavior in this phase.
4. Keep Teacher feedback on `/phan-hoi/gui` as required by SCR-FB-001/UC-FB-001. Teacher receives Teacher navigation/context; preserve Student role, navigation, labels, access, and POST behavior.
5. Update focused existing coverage for Teacher authorization/data states and both Student/Teacher feedback behavior. Do not add AI report-save/history coverage in this phase.
6. Verification gates: run and record `pnpm verify:baseline`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, and `pnpm build`. Run `pnpm test:integration` for API/database behavior changes and `pnpm test:e2e` for the critical Teacher user path. Record any skipped gate and why.

## Acceptance boundary

The non-AI Teacher routes and shared feedback actor behavior conform to the applicable R3 APIs/rules/states, and Student behavior remains unchanged. The deferred AI screens/actions remain unimplemented and are not reported as complete. This work does not change AI runtime dispatch or any Student/Admin feature.
