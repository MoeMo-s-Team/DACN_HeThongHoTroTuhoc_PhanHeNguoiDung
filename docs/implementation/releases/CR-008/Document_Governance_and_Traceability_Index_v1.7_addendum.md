# Document Governance & Traceability Index v1.7 — CR-008 Downstream Addendum

**Date:** 2026-12-13  
**Status:** APPROVED — DOWNSTREAM AUTHORITY  
**Baseline freeze:** `DACN-REQ-UC-BL-2026-10-26-R3` remains unchanged. Read with R3 Index v1.2 and existing approved CR-005/CR-006 downstream addenda.

## Purpose

Register CR-008 v1.0 as downstream authority without editing `docs/baseline/`, R3 freeze record, or `BASELINE_MANIFEST.sha256`. The original baseline remains the authority except for the explicitly scoped amendments below.

## Change registry

| ID | Version/status | Scope | Release artifact |
|---|---|---|---|
| CR-002 | v1.0 Approved; incorporated into R3 | AI capacity and runtime failure semantics | R3 baseline |
| CR-005 | v1.0 Approved; downstream authority | AI runtime portability | CR-005 release package |
| CR-006 | v1.0 Approved; downstream authority | AIRequestLog persistence failure semantics | CR-006 release package |
| CR-008 | v1.0 Approved; downstream authority | Student Topic mastery from assessment/quiz history; independent Lesson catalog/content; same-Topic StudyTask links | `docs/implementation/releases/CR-008/` |

## Active downstream authority map

| Area | Frozen source retained | CR-008 supplement |
|---|---|---|
| Student requirements / rules | SRS v1.6 and Business Rules v1.4 | CR-008 §§2–4 define effective Student mastery, shared Lesson rules, same-Topic task links, and catalog/content expectations. Teacher semantics unchanged. |
| Student use cases / UI | UCS v1.2, Sitemap v1.1, Wireframe v1.1 | CR-008 allows the already-approved CR-007 lesson/quiz screens and refines catalog grouping, mastery display, and shared task links. |
| Public Student API | API Specification v1.5 | Existing CR-007 routes remain. CR-008 permits only necessary computed Student DTO fields; no new AI endpoint. |
| Database | Database Design v1.0 and current schema | No mastery projection/migration in approved plan; immutable source histories are queried. Existing Course→Topic→Lesson and nullable StudyTask→Lesson relations remain. |
| AI | AI Contract v1.0 and immutable Schema Pack Release 1 | Student score inputs use shared effective mastery. Adjustment receives a scoped Schema Pack Release 2 input overlay and prompt v2; Release 1 remains unchanged. Model/endpoints unchanged; backend selects Lessons. Reassess capacity/conformance before claiming runtime readiness for the expanded input. |
| Implementation | CR-008 plan and code | `IMPLEMENTATION_PLAN_CR-008.md`; changes remain Student-only, with fresh verification required. |

## Frozen boundary

This addendum is not an R4 re-freeze and does not alter R3 hashes. It registers downstream behavior only. CR-008 release artifacts/checksums are separate from the baseline manifest. No merge or commit is implied.
