# Student AI T4 request deadline — draft change request

**Status:** DRAFT; no baseline or runtime deadline changed.

## Conflict and evidence

SRS v1.6 §§AI-REQ/ERR-007 (lines 2190, 2248, 2687) requires a maximum 60-second NestJS AI request deadline. The currently deployed FastAPI and NestJS boundaries also use 60 seconds. On the T4 14B candidate, two first requests after model load/restart returned HTTP 504 at 60.08 and 60.06 seconds; 18 warm requests succeeded within 43.30 seconds. CLI preload alone did not remove the first-prompt failure.

## Affected scope

- `UC-STU-004/005/009`, `FR-STU-004/005/009`; `FR-COM-005/006`; `AI-REQ-015..023`; CR-002/XAI-001 and XAI-002.
- `API-STU-ANALYSIS-001`, `API-STU-PLAN-001`, `API-STU-ADJUST-001/002`; `SCR-STU-004/005/008` may observe a longer wait or a later timeout, with response shape and error codes unchanged.
- NestJS AI Gateway, FastAPI external attempt timeout, and runtime/benchmark documentation would need aligned updates; no database schema change.

## Proposed behavior and impact

Permit up to 300 seconds for a Student AI external attempt using a released T4 model profile, with the same single-attempt, logging, output validation, failure and human-confirmation semantics. Retain the 60-second limit for other profiles until separately evaluated. Benchmark cold and warm latency, gateway/proxy deadlines, client waiting behavior and cancellation before approving a new value. This proposal does not authorize implementation or amend the frozen baseline.
