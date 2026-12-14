# Student AI minute precision — revised change request

**Status:** APPROVED — Project Owner approved this draft in this conversation on 2026-12-13; implementation is authorized within the scope below.
**Related approved change:** [Student AI Functional Development Phase 1](CR-Student-AI-Functional-Dacn-Development-Phase1-DRAFT.md)
**Related technical proposal:** [TP-001 — Preserve Fractional Study Availability Minutes](../technical/TP-001-study-plan-available-minutes-precision.md)
**Decision:** In the approved Phase 1 development mode only, round normalized study availability to whole minutes and retain the existing integer database column.

## 1. Conflict and current behavior

The frozen contract accepts `availableHoursPerWeek > 0` and currently defines normalization as `availableMinutesPerWeek = availableHoursPerWeek × 60`. The backend returns and passes that JavaScript number through Generation Preview. The existing Prisma/database field `StudyPlan.availableMinutesPerWeek` is a signed 32-bit integer, so values such as `6.333` hours normalize to `379.98` minutes and cannot be applied as-is.

TP-001 §3 explicitly prohibits rounding or rejecting contract-valid positive inputs without an approved change request. The approved Phase 1 change request also excludes database schema changes. The Project Owner approved resolving the persistence mismatch with whole-minute values, including the bounds below.

## 2. Affected authority and traceability

- `UC-STU-003/005/006`, `FR-STU-003/005/006`, `BR-037`, `DATA-REQ-005`.
- `API-STU-CONTEXT-001`, `API-STU-PLAN-001/002` and the existing Preview → Apply behavior.
- `SCR-STU-003/005` for entered hours and the displayed normalized weekly availability.
- `StudyPlan.availableMinutesPerWeek` in the current Prisma schema and database design.
- Approved Phase 1 scope: Student AI flows on development `dacn`, including Preview and Apply.

Frozen baseline documents and `BASELINE_MANIFEST.sha256` remain read-only. If approved, this CR authorizes a successor governance update/erratum for the affected requirement and API semantics; it does not itself edit or release those documents.

## 3. Proposed behavior for approval

Only when the exact Phase 1 server-side opt-in is active on development `dacn`, the backend interprets the positive JSON number's shortest decimal representation as decimal hours and calculates:

```text
availableMinutesPerWeek = round-to-nearest-integer(availableHoursPerWeek × 60)
```

Round to the nearest integer minute and round exact half-minute values upward. The implementation must honor decimal half-minute inputs (for example, `1.025` hours is exactly `61.5` minutes and rounds to `62`) despite binary floating-point multiplication artifacts. Use the same canonical integer in the context validation response, Generation AI input, Preview, Apply persistence, and subsequent current-plan reads.

Because the existing database field is a signed 32-bit integer and `DATA-REQ-005` requires stored minutes greater than zero, accept a request only when the rounded value is an integer in `[1, 2,147,483,647]`. Reject values that round to zero or exceed the database range as the existing request validation error, before inference, TemporaryContext creation, or business-data writes. This means positive inputs below 0.5 minute per week are not accepted, and requests above the integer storage range are not accepted. The API route and response shape do not change; the normalized numeric value can differ from the current fractional result.

Examples:

| Hours per week | Normalized minutes | Result |
|---:|---:|---|
| `6.333` | `380` | Accept |
| `0.025` | `2` | Accept; 1.5 minutes rounds upward |
| `0.001` | `0` | Reject before AI or persistence |

## 4. Scope and controls

- Applies only to Student study-context validation and Study Plan Generation Preview/Apply while the exact approved Phase 1 mode is enabled on development `dacn`.
- When Phase 1 is off, or in any other environment/database, retain the frozen baseline's existing `availableHoursPerWeek × 60` behavior. CP-002 fixture availability values are already whole minutes and remain unchanged.
- Does not alter Learning Analysis, Adjustment, task `expectedMinutes`, deadline validation, ownership, authentication, semantic checks, replay protection, transaction handling, or the 60-second AI timeout.
- Keeps the Prisma/database integer field; no schema migration is proposed.
- Does not change model, prompt, runtime, capacity certification, production authorization, manual CRUD, or CP-002's approved access/data scope.
- Keeps Phase 1 server-side opt-in default-off, development-only, and subject to its existing expiry.

## 5. Implementation and verification impact

Implementation passes the existing server-side Phase 1 preflight state into the shared context-validation path; only Phase 1 requests use decimal-safe whole-minute normalization. The public endpoint shape remains unchanged. Add boundary tests for just-below/at/above half-minute values (including `1.025` hours), values that round to zero, the maximum stored integer, values above it, and a characterization that non-Phase-1 behavior remains unchanged. Add an API test showing the existing `VALIDATION_ERROR` details let the form identify a Phase 1 range error without exposing the opt-in. Add a test-database integration flow for a fractional-hour request through Preview → Apply → current-plan readback, asserting that the rounded integer is passed to AI and persisted exactly. Retain tests for ownership, no-op, replay, and existing CP-002 behavior.

This approved CR is the scoped requirements update authorizing the development Phase 1 behavior described here; it does not change the frozen baseline or authorize production use. No separate frozen-baseline release is a prerequisite for this development-only activation. Re-run applicable lint, typecheck, unit, integration, build, and baseline verification gates. Run integration tests only against the isolated test database. Do not enable Phase 1 on `dacn` until implementation and verification are complete.

## 6. Risks and compatibility

- Students may see a normalized value differing by up to 0.5 minute per week from the current Preview calculation.
- Inputs that round to zero or exceed the existing integer range newly fail validation under the Project Owner-approved bounds; the frozen baseline remains unchanged, and this CR supersedes it for this development-only scope.
- Existing integer StudyPlan rows remain unchanged. No data migration is required.
- This resolution intentionally chooses integer-minute semantics only for Phase 1 development. Production and all other modes retain frozen behavior; resolving TP-001 there requires a separate approved change. TP-001 Option A/Float migration remains one alternative for a future scope.

## 7. Approval record

**Approved by:** Project Owner, in this conversation.
**Approval date:** 2026-12-13.
**Approved decisions:** In exact Phase 1 development mode only, round the input's shortest decimal representation to the nearest whole minute; half-minute rounds upward; rounded values must be within `[1, 2,147,483,647]`; retain the existing integer database field; reject out-of-range inputs before AI inference or writes using the existing validation error. Phase 1 off, CP-002, and production keep the current baseline conversion behavior.
**Implementation status:** Authorized by this CR. Frozen baseline files remain unchanged; any successor governance update is a separate release action.
