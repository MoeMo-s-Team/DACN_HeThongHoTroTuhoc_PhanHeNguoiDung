# CP-003 Generation Prototype Results

**Date:** 2026-11-24
**Status:** Prototype logic checks passed; CP-003 rules remain **PENDING APPROVAL**.
**Scope:** Isolated synthetic Generation planner and validator only.

## Result

Implemented a standalone prototype in this directory. It is not imported or called by NestJS/FastAPI, does not change production/runtime/schema/baseline files, and contains no network or GPU adapter.

The prototype exercises the five readiness functions:

- `computeCapacityPeriods`: 7-day periods anchored at `planningStartAt`, with prorated final-period minutes rounded down.
- `computeKmax`: `R = Σ floor(periodBudget / Q)` and `Kmax = min(C, R, 3M)`, using experiment values `Q=120` minutes/task and `C=10` tasks/plan. Actual output count `n` is bounded by `Kmax`.
- `allocateOrderedStages`: coverage-first candidate slots across `NẮM → THỰC HÀNH → TỰ KIỂM TRA`; each period receives no more than its computed capacity.
- `validateSlotSubset`: candidate Topic membership, unique/known `slotRef`, mapping, stage prefix, slot duration/date, required fields, proposed text bounds, duplicate checks, excess tasks, and malformed/incomplete JSON. Invalid output is rejected as a whole.
- `classifyOutcome`: `NO_CAPACITY`, `NO_MATCH`, `PARTIAL`, `READY`, or `REJECT`.

Fixtures are synthetic and cover 3, 10, and 24 Topics; a goal matching a GOOD Topic; insufficient time; a near deadline; and a partial plan. The GOOD Topic is not filtered out based on classification. No model relevance judgment is simulated.

The mock stream harness rejects a 58-task payload and an infinite stream when the finite byte ceiling is reached, and rejects a stalled stream at timeout. It never returns a truncated string as success. These checks prove only the prototype reader's behavior with synthetic adapters; they do not show that Ollama or a model stops generation at the same limits.

## Proposed assumptions — not approved rules

The 7-day period and partial-period prorating follow the CP-003 readiness proposal. `Q=120`, `C=10`, the three-stage order, and `Kmax` are experiment values only. `Kmax` is treated as an upper bound; valid output with fewer tasks is classified `PARTIAL`, while an empty valid output is `NO_MATCH`. API behavior for those outcomes remains undecided.

The validator uses the readiness document's proposed limits: `planTitle` and `title` ≤80 Unicode code points, `goal` ≤140, and `reason` ≤120 or null. It detects repeated Topic-stage pairs and exact normalized title/goal repetitions for a Topic. It cannot reliably recognize semantic paraphrase duplicates or judge whether a Topic is relevant to a free-text goal; those still need an approved rubric and human review. All of these rules remain **PENDING APPROVAL**.

## Ollama generation-time enforcement

Ollama's current Structured Outputs documentation describes passing a JSON Schema through `format` and says structured outputs enforce a schema; the API documentation also describes JSON Schema in `format` ([Structured Outputs](https://github.com/ollama/ollama/blob/main/docs/capabilities/structured-outputs.mdx), [API documentation](https://github.com/ollama/ollama/blob/main/docs/api.md)). This supports the existence of a constrained structured-output path in documented Ollama versions.

**`maxItems` / `maxLength` enforcement during decoding on the available Ollama 0.40.14 build and intended model: UNVERIFIED.** The documentation reviewed does not establish those exact keywords for that build/model, and no inference was run. Post-inference validation in this prototype is not generation-time enforcement. A finite byte/timeout guard is also only mocked here; it does not prove Ollama stream cancellation or a bounded completion budget on T4.

## Verification

| Check | Result |
|---|---|
| Prototype unit tests | **PASS** — 9/9 tests |
| Prototype TypeScript check | **PASS** — strict standalone `tsc` over source and tests |
| Prototype ESLint | **PASS** |
| Workspace `pnpm typecheck` | **PASS** — API, web, and contracts packages |
| Workspace `pnpm lint` | **PASS** — API and web packages |
| Workspace `pnpm test` | **PASS** — API 25 suites / 198 tests; web 21 files / 105 tests |
| `pnpm verify:baseline` | **PASS** — baseline manifest hashes verified |
| `git diff --check` | **PASS** for tracked changes; untracked prototype files also passed the trailing-whitespace scan |
| Ollama JSON Schema bounds under generation | **UNVERIFIED** — no model inference; GPU not called |
| T4 latency / 60-second deadline | **NOT RUN** |

The workspace checks do not discover this standalone `tools/` directory, so prototype tests, typecheck, and lint were also run directly against its files. No build, API integration, HTTP 504 reproduction, or T4 benchmark was run.

## Traceability and governance

This prototype follows `docs/proposals/change-requests/CP-003-Readiness-Review.md` §10, with the same proposed scope. The readiness review states prototype-only readiness, while implementation and release are **NO-GO**. The proposal identifies potential conflicts with `FR-STU-005/006`, `BR-037`, `API-STU-PLAN-001/002`, and AI Contract v1.0 §9/§15/§17. This work changes none of those authorities; CP-003 decisions D-01…D-15 remain pending, and no API outcome is approved here.

## T4 decision

**NO-GO for an independent T4 benchmark at this time.** The mock bounded reader and local unit tests do not prove generation-time array/string limits, finite completion on the target runtime, cancellation behavior, or the 60-second SLO. Reconsider after the AI/runtime owner verifies a generation-time bound on the pinned Ollama build/model (or an equivalent finite decode budget with fail-closed incomplete-JSON handling) and approves the isolated GPU experiment. This prototype makes no claim that HTTP 504 has been fixed.

