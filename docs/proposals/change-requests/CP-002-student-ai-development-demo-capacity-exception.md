# CP-002 — Development Demo Exception for Student AI Capacity Preflight

**Status:** APPROVED — scoped development demo waiver; not a capacity certification
**Created:** 2026-11-16
**Author:** Codex
**Trigger:** Request to enable real Student AI inference against a development VM before capacity certification is approved.

## 1. Summary

Request a narrowly scoped development demo mode, disabled by default, that permits the three existing Student AI tasks to dispatch to the configured runtime before a capacity profile has been approved. The exception must only work when both `NODE_ENV=development` and `DEMO_STUDENT_AI_ENABLED=true`; production and every other AI task remain fail-closed. This mode is not capacity certification and must not be represented as such.

## 2. Reason for Proposal

- [x] Implementation phát hiện conflict giữa requirement và nhu cầu mới.
- [x] Existing baseline behavior cần thay đổi.
- [x] AI behavior cần thay đổi.

The request requires live inference while explicitly stating that capacity certification is not approved. The current R3 rule rejects every external attempt when the required deployment-bound profile is missing or invalid.

## 3. Affected Baseline

| Type | Reference | Current meaning |
|---|---|---|
| Use Case | `UC-STU-004` | Student requests AI learning analysis. |
| Use Case | `UC-STU-005` / `UC-STU-006` | Student previews an AI study plan and separately applies it. |
| Use Case | `UC-STU-009` | Student previews and separately applies an AI plan adjustment. |
| Requirement | `FR-STU-004`, `FR-STU-005`, `FR-STU-009` | Student AI analysis, plan generation and plan adjustment behavior. |
| Requirement | `AI-REQ-015..023` | Runtime failure handling, actual-attempt logging, runtime dependency, and eligibility checks. |
| Business Rule | CR-002 / XAI-001; `AI-DD-011` | A missing, malformed or mismatched capacity profile fails before network dispatch. |
| API | `API-STU-ANALYSIS-001`, `API-STU-PLAN-001`, `API-STU-ADJUST-001/002` | Existing Student endpoints and Preview/Apply semantics. Request/response schemas are proposed to remain unchanged. |
| Screen | `SCR-STU-004`, `SCR-STU-005`, `SCR-STU-008` | Existing Student AI screens; failures are shown and Apply remains an explicit Student action. |
| AI | AI Contract v1.0 §5.8, §17 and current capacity-preflight requirements | All six task keys require a released, correctly bound capacity profile before dispatch. |

## 4. Current Baseline Behavior

After authorization, input validation, minimum-data and business eligibility checks, backend capacity preflight must run before network dispatch. A missing, malformed or mismatched capacity profile returns `502 AI_RUNTIME_FAILURE`, creates no `AIRequestLog`, and does not call the runtime. This rule applies to all AI tasks, including the three Student tasks above.

## 5. Proposed Behavior

1. Add `DEMO_STUDENT_AI_ENABLED=false` by default to backend configuration and the example environment file.
2. Only when `NODE_ENV=development` and the flag is exactly `true`, permit dispatch for `STUDENT_LEARNING_ANALYSIS`, `STUDENT_STUDY_PLAN_GENERATION`, and `STUDENT_STUDY_PLAN_ADJUSTMENT` despite the missing/unapproved capacity profile.
3. The mode does not bypass input/output schema validation, semantic validation, reference boundaries, eligibility, ownership, or Apply-time data checks. It does not change the 60-second timeout, retry behavior, API schemas, or human confirmation.
4. A real dispatched attempt continues to produce its normal `AIRequestLog`. Runtime failures return the existing clear API error and never create or apply a preview.
5. With the flag off, in any non-development environment, or for any non-Student task, the current fail-closed behavior remains.
6. The mode is explicitly an uncertified demonstration. It must not create, imply or claim a capacity certification.

## 6. Why Existing Baseline Cannot Satisfy the Request

The runtime and three Student feature flows already exist, but the frozen preflight deliberately prevents all inference while no approved capacity profile is available. Reusing the existing runtime gateway cannot meet the request because it would still fail before dispatch. Bypassing that check changes the normative AI governance behavior, even if limited to local development and the API contract stays byte-for-byte the same.

The requester also says not to modify AI Contract v1.0. That constraint conflicts with the contract's all-task fail-closed rule. Human review must decide whether to authorize a narrowly documented development-only exception/waiver while leaving the contract artifact untouched, or require a contract revision before implementation. No implementation can be both contract-conformant and perform the requested uncertified dispatch under the current text.

## 7. Impact Analysis

### Requirements / Use Cases

- `FR-STU-004/005/009`, `UC-STU-004/005/006/009`: successful demos become possible before certification; functional behavior after dispatch remains unchanged.
- `AI-REQ-015..023`: capacity gating gains a development-only exception, while other failure, logging and eligibility requirements remain.

### Business Rules

- CR-002 / XAI-001 and AI-DD-011 currently prohibit dispatch without the approved profile. The exception needs explicit approval and must be limited to the stated environment and task keys.

### API

- Existing route, request, response and error schemas remain unchanged.
- Successful requests will now dispatch and can return existing outputs when the development flag is enabled.

### UI / Wireframe

- Existing error display should show runtime errors. No new confirmation flow is proposed; the existing Preview then Apply sequence remains mandatory.

### Database

- No schema change. Real inference attempts use existing `AIRequestLog` behavior and previews use existing TemporaryContext behavior.

### AI

- No model, prompt, schema or capacity profile change is proposed. The VM's output remains un-certified for capacity under this mode.
- AI Contract v1.0 conflict requires an explicit governance decision as described in §6.

### Tests

- Test enabled + development allows only the three Student task keys through the capacity gate.
- Test disabled + development remains fail-closed.
- Test enabled + production remains fail-closed.
- Keep existing gateway, output/semantic validator, Preview/Apply and failure tests.

### Existing Documentation

- `.env.example` would document the opt-in flag; no frozen baseline or manifest would be edited.

## 8. Risks

If approved, the model may time out or return invalid outputs, and this mode does not establish safe capacity for larger or concurrent workloads. Limiting the bypass to development and three task keys reduces accidental exposure but does not establish production readiness.

If not approved, live Student AI inference remains blocked until a correctly bound capacity profile is approved and configured.

## 9. Proposed Downstream Updates

- [ ] SRS
- [ ] Business Rules
- [ ] Use Case Diagram
- [ ] Use Case Specification
- [ ] Activity Diagram
- [ ] API Specification
- [ ] UI Sitemap
- [ ] Wireframe Specification
- [ ] Architecture
- [x] AI Contract conflict — resolved through the scoped downstream waiver and governance addendum; the frozen Contract text remains unchanged.
- [ ] Database Design
- [x] Test artifacts
- [x] `.env.example`

This list is impact analysis only. No frozen artifact is changed by this approved proposal.

## 10. Implementation Hold and Release

**Affected implementation status:** APPROVED FOR THE SCOPED DEMO WAIVER ONLY.

The Project Owner explicitly approved this limited exception on 2026-12-10. The approval is recorded in `docs/implementation/releases/CP-002/Project_Owner_Approval_Record_CP-002_2026-12-10.md` and registered by the accompanying governance addendum. The approved record resolves §6's conflict by treating this as a documented downstream waiver of the capacity-profile dispatch gate for the one development demo scope below; it does not amend the frozen AI Contract, CR-002, or released CR-005 documents.

The waiver is limited to `NODE_ENV=development`, `DEMO_STUDENT_AI_ENABLED=true`, the three Student task keys, a privately tunneled Tesla T4 runtime, and an isolated database containing synthetic data. The operator must verify VM identity, exact source/runtime/model binding, private tunnel, and database isolation before enabling the flag; the code does not verify GPU hardware or synthetic database contents. Disable the flag and stop after the authorized demo. The waiver does not approve or claim a capacity profile and does not authorize production or other AI tasks.

## 11. Decision

**Decision:** APPROVED — development-only Student AI demo waiver, as scoped in §10.
**Approver:** Project Owner (explicit approval received 2026-12-10)
**Decision Date:** 2026-12-10
**Notes:** AI Contract v1.0 §§15.4/17, CR-002/XAI-001, and CR-005's fail-closed dispatch rule remain unchanged. The release record provides only a narrow, temporary downstream exception for the approved demo. `deployment/model-manifest.json` remains `capacityCertification: NONE`.

Codex must not approve this proposal, register a `CR-*`, or edit frozen baseline artifacts.
