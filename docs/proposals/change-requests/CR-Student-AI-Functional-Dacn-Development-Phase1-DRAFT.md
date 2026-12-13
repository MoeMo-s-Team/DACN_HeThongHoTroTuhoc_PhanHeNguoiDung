# Student AI functional use on `dacn` — change request

**Status:** APPROVED — Project Owner decision received in this conversation on 2026-12-13  
**Scope:** `NODE_ENV=development`, database `dacn`, Student AI task keys only
**Exclusive expiry:** 2027-02-01 00:00 Asia/Ho_Chi_Minh (23:59 on 2027-01-31 is the last approved minute)

## Approved decision

The Project Owner approved active Students using Learning Analysis, Study Plan Generation Preview/Apply, and Study Plan Adjustment Preview/Apply with their own valid `AssessmentResult`, `Topic`, `StudyPlan`, and `StudyTask` records and freely entered goals, study time, and future deadlines. The approval permits the necessary development educational data, including non-fixture records and entered goals, to be sent to the private Qwen2.5 14B runtime when those records are authorized for development processing. It removes CP-002 synthetic identity, ID namespace, goal, availability, and deadline restrictions only in the separate Phase 1 mode. Production remains fail-closed without capacity certification.

## Affected authority and existing behavior

`UC-STU-004/005/006/009`, `FR-STU-004/005/006/009`, `BR-001/004/005/006/021/034/035/037/041`, `AI-REQ-015..023`, `API-STU-ANALYSIS-001`, `API-STU-PLAN-001/002/003`, `API-STU-ADJUST-001/002`, `SCR-STU-004/005/008`, AI Contract v1.0 §§15.4/17, CR-002/XAI-001, and CR-005 are affected. The frozen SRS/API already allow custom goals, positive study time, future deadlines, and per-Student records. Their AI capacity gate remains fail-closed without certification.

The approved [CP-002 demo waiver](CP-002-student-ai-development-demo-capacity-exception.md) and [released development database addendum](../../implementation/releases/CP-002/CP-002-dacn-development-data-scope-addendum-approved.md) permit uncertified dispatch only for exact synthetic Students and data. The addendum explicitly requires fixture goals, 120/180/240/300 minutes per week, a fixed `2026-12-31T23:59:59.000Z` generation deadline, seed or generated ID namespaces, restricted Preview text edits, and expiry at 2026-12-17 23:59 Asia/Ho_Chi_Minh. It does not authorize non-synthetic records or a new model digest merely because the environment is development. The current Qwen2.5 14B candidate manifest has no approved capacity certification.

## Approved behavior and controls

1. Add a distinct, server-side opt-in for this approved Phase 1 scope. It must require exact `development` environment, `dacn` database, valid authenticated runtime configuration, active Student identity, and one of the three Student task keys. It expires automatically at the exclusive cutoff above. The existing CP-002 synthetic mode and demo database continue to behave as approved. Default is off; no production bypass.
2. Use existing Student-owned, valid rows and backend validation for assessment, Topic, current plan, and TODO tasks. Accept custom goals, positive weekly hours, and a future deadline under the existing API rules. Retain `422 INSUFFICIENT_DATA` and business-ineligibility responses where the baseline requires them.
3. Keep schema, semantic, topic/task reference validation, one inference attempt per request, 60-second timeout and `504 AI_TIMEOUT`, request logging, Preview → explicit Apply, Apply-time revalidation, atomic transaction, context replay, and ownership. No AI output may write business data without Student confirmation.
4. Allow the existing API-permitted Preview text edits. Preserve plans and tasks after refresh. Distinguish a proposed Adjustment with effective changes from an unchanged/no-op proposal using existing response semantics; any new public field or error requires a separate contract decision.
5. Do not change AI model, prompt, runtime, database schema, public REST contract, or manual CRUD. Do not interpret this development authorization as production capacity certification.

## Implementation impact

- Replace the `dacn` capacity preflight/expiry and synthetic dispatch checks in `apps/api/src/ai/ai-capacity-preflight.ts`, `ai.service.ts`, and `ai-synthetic-data-scope.ts` only for the new mode.
- Update Generation and Apply in `apps/api/src/student/study-plan-generation.service.ts` and `study-plan-apply.service.ts` so the approved mode accepts arbitrary valid input/rows and editable previews; keep legacy CP-002 context lineage checks for already issued synthetic previews.
- Update Adjustment in `apps/api/src/student/study-plan-adjustment.service.ts` to select the actual Student current plan and validate its TODO tasks without seed ID filtering in the new mode.
- Add server environment documentation and synthetic multi-Student integration tests covering custom input, missing data, Preview/Apply/refresh, ownership, validation, no-op, and timeout. Use a dedicated test database. Keep existing CP-002 tests.

## Approval and release gate

**Approval received:** The Project Owner explicitly approved the Phase 1 scope, private Qwen2.5 14B dispatch, use of development data outside CP-002 fixtures when authorized for development processing, separate default-off server opt-in, and expiry through 2027-01-31 23:59 Asia/Ho_Chi_Minh. The Project Owner separately confirmed in this conversation that the Student data on `dacn` which these flows can read is permitted for processing and dispatch to the private runtime. This is a development-only exception, not production capacity certification. The 60-second timeout and cold-start 504 limitation remain.

**Activation condition:** Tests on a separate database must pass. The operator must verify the server is connected to `dacn`, the private runtime URL/token are configured, and no production data is in scope. Set `STUDENT_AI_PHASE1_ENABLED=true` only in the private NestJS environment and restart the API process. Set it to `false` or remove it and restart to disable new inference and Phase 1 Apply. Existing CP-002 controls remain unchanged.
