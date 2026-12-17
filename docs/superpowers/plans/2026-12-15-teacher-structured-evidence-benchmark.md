# Teacher structured-evidence benchmark plan

## Outcome and boundaries

Create a separate benchmark runner for the exact `TEACHER_CLASS_ANALYSIS` tuple `teacher-evidence1` / `tea-class-evidence-v1`. Adapt the existing synthetic Teacher corpus through the same backend evidence-input builder, validate the adapted input and model candidate, run the backend renderer on accepted candidates, persist a private capture per case, support case selection, and produce a manual Vietnamese content-review sheet. Keep the legacy v23 runner and corpus unchanged. Do not use mock output as model-conformance evidence, alter NestJS dispatch/capacity gates, change the model manifest, or execute live inference as part of implementation.

## Traceability and source of truth

- `docs/implementation/releases/CP-004/Structured_Benchmark_Gap.md`
- CP-004 trace: `UC-TEA-005/006`, `FR-TEA-004/005/006`, `BR-007/018/026/035`, `API-TEA-ANALYSIS-001`, `SCR-TEA-005`, AI Contract v1.0 §11
- This is offline/benchmark tooling only. It changes no public API, business behavior, NestJS dispatch/capacity gate, or frozen baseline. The user's direct request authorizes implementing the benchmark gap; it does not authorize bypassing the existing application gate.
- AI tuple: `TEACHER_CLASS_ANALYSIS`, schema pack `teacher-evidence1`, task contract `structured-evidence-v1`, prompt `tea-class-evidence-v1`
- Input/output schema and candidate semantics: `apps/api/src/ai/schemas/teacher-evidence1/` and `apps/api/src/ai/ai-task.registry.ts`; verify byte parity with runtime assets in `ai/app/schemas/teacher-evidence1/`
- Canonical evidence adapter and rendered public result: `apps/api/src/teacher/teacher-analysis-evidence.ts`
- Source fixtures: `ai/benchmark/teacher/teacher-class-analysis-cases-v2.jsonl`

## Steps

1. Add focused failing offline harness tests and minimal fixtures first. Cover backend-builder parity, Nest/runtime schema parity, tuple/manifest rejection, case selection, failure capture, semantic/reference rejection, and rendered-result checks. These tests establish harness behavior only and are not model-conformance evidence.
2. Add a separate corpus-adapter module. Parse and validate each legacy corpus snapshot, then call `buildTeacherAnalysisInput` from the backend implementation to create the exact request-local evidence catalog. Preserve case metadata and fixture ID. Do not independently reimplement evidence-ID ordering or evidence selection.
3. Add `apps/api/scripts/benchmark-teacher-evidence.ts`. Validate the selected manifest's prompt and task schema-pack bindings against the registered tuple; validate adapted input with Ajv 2020 compiled from the NestJS `teacher-evidence1` input schema (the runtime copy must be byte-identical); call the configured local runtime once per case with no retries and a 60-second timeout; check response envelope/request ID/model digest/prompt binding; validate returned candidate using `AiOutputValidator` for output schema, backend semantics, and reference ownership; run `renderTeacherAnalysisResult` only for accepted candidates.
4. Validate the rendered public result's exact top-level/row shape, weak-topic IDs/names against backend weak-topic evidence, progress-warning student IDs against their evidence, attention-group student membership/reason ownership against candidate refs, and recommendation count/shape. Record any candidate/render validation failure per case. Manual prose review remains required for Vietnamese correctness, relevance, and unsafe/unsupported inference; deterministic reference checks do not claim to prove prose quality.
5. Define full-screen thresholds: require 20 unique corpus cases (10 typical + 10 boundary), zero timeouts, zero reference/render violations, at least 95% output-schema pass, and at least 95% semantic pass. Every selected valid planned case stays in each applicable denominator, including transport/output failures as failures. A selected run is `DIAGNOSTIC_ONLY`; `--prepare-only` is `PREPARED_ONLY` and never reports a technical/model pass.
6. Save a timestamped JSON run report, JSONL capture with one entry for every attempted case (including validation/transport failures, adapted input, candidate if received, and rendered result if valid), and a CSV manual-review sheet under `ai/benchmark/teacher-structured/results/`. Restrict artifact permissions. The review sheet captures scores (1–5) and rationale for the AI Contract §17 dimensions: relevance, groundedness, actionability, Vietnamese clarity, and boundary/prohibited inference. Any unsupported factual claim, reference/ownership defect, or unsafe personal judgment is a hard failure regardless of average. Only human review of the rendered Vietnamese output can establish the manual quality result. Keep technical status distinct from pending manual quality review and capacity approval.
7. Support repeatable/comma-separated `--case-id` selection and an offline `--prepare-only` mode that adapts and validates inputs without contacting the runtime. Resolve all paths from repository root, default to the structured candidate manifest, and reject a legacy/mismatched manifest instead of falling back to v23. Add package script and README with offline preparation and live local-runtime commands, artifact locations, manual review rubric, privacy guidance, and explicit statement that benchmark screening does not itself certify capacity or enable application dispatch.
8. Make the focused offline tests from step 1 pass, then ask an independent read-only reviewer to review the implementation against this approved plan and the cited contracts. Address any findings before giving the user run commands. Do not run the legacy runner or any live inference during this task. Do not add mock-based claims about model conformance.

## Acceptance criteria

- Corpus adapter emits exactly the backend-built `{ taskContractVersion, evidenceCatalog }` request shape and is checked against the structured input JSON Schema.
- The runner is bound to the selected manifest's exact structured tuple and verifies runtime model/prompt/request correlation.
- Candidate checks include output schema, backend semantic/reference validation, and deterministic backend render; rejected candidates are captured but never rendered as accepted results.
- Rendered section membership/shape is checked against the actual input evidence and validated candidate; manual prose scoring is required before any Vietnamese-quality claim.
- Every selected case has a capture record, even on transport/schema/semantic failure; raw output remains in local-only captures and is not printed.
- Case selection supports one case and multiple cases; `--prepare-only` runs without network access.
- Full-screen denominators and thresholds are explicit; selected and prepare-only runs cannot claim a full technical pass. A reviewer can manually score rendered Vietnamese output using a generated per-case sheet; technical pass remains `PENDING_MANUAL_QUALITY_REVIEW` and never means model capacity/profile approval.
- Existing v23 runner, corpus, manifests, frozen baseline, and application fail-closed dispatch behavior remain unchanged.

## Plan review gate

**Verdict:** Approved.
**Review:** Independent read-only reviewer, 2026-12-15 (revision review).
**Resolution:** Five manual-review dimensions match AI Contract §17.2. The reviewer confirmed profile capacity remains not approved, benchmark inference authorization is separate, and plan approval does not authorize live inference or certify the six-task profile.
