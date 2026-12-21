# Teacher structured-evidence prompt correction plan

## Outcome and boundaries

Correct the structured Teacher prompt based on the failed v1 and v2 focused captures. Add explicit structured evidence-reference rules, catalog-derived valid attention-group choices, and exact value-aware action/reference constraints so the model selects only combinations already allowed by backend semantics. Version the prompt tuple to `tea-class-evidence-v3`; keep output schema, backend validation, deterministic rendering, public API, and fail-closed dispatch unchanged. Do not weaken validation or repair model candidates.

Trace: `UC-TEA-005/006/007/008`, `FR-TEA-004/005/006/008`, `API-TEA-ANALYSIS-001`, AI Contract v1.0 §11 and CR-005 v1.0. Evidence: `ai/benchmark/teacher-structured/results/teacher-evidence-report-2026-12-15T06-41-01-567Z.json` and its matching JSONL capture.

## Diagnosis

The v1 five outputs passed JSON Schema but all failed semantic/reference checks because the structured tuple did not receive the detailed legacy audit rules. The v2 correction eliminated unknown IDs, but all five still failed semantics: mixed reason sets, class/topic evidence in student groups, zero overdue tasks selected for a class-progress recommendation, and repeated/misowned students in case 16. The model still has to derive valid group membership from individual facts. The follow-up supplies the exact valid group alternatives computed from the input catalog, using only IDs present in that catalog.

## Steps

1. Add failing runtime tests for catalog-derived attention-group alternatives and value-aware recommendation constraints. Verify that each group option has an exact reason signature, contains only matching student ATTENTION_REASON IDs (or progress-only students), never repeats students across options, never contains IDs absent from the current catalog, and obeys schema limits (`reasonCodes` <=3, `evidenceIds` <=15, selected groups <=5). Deterministically chunk by whole student with chunk size `floor(15 / reasonCount)` so no member is split across alternatives. Cover more than 15 evidence references and more than five alternatives. Assert that the prompt identifies the specific admissible recommendation IDs for the current catalog, including rejecting zero overdue counts and 100% completion as class-progress recommendations. An empty group choice list must require empty `attentionGroups`.
2. Add the catalog-derived group alternatives and allowed-reference map to the structured prompt in `ai/app/main.py`. Keep legacy prompt construction unchanged. Do not add static IDs, alter evidence schema, repair candidates, or bypass NestJS validation.
3. Bump only the structured Teacher prompt version to `tea-class-evidence-v3` in the Python and NestJS task registries and benchmark runner. Update pinned tuple tests in `apps/api/src/ai/ai-task.registry.spec.ts`, `apps/api/src/ai/teacher-evidence-benchmark.spec.ts`, and `ai/tests/test_teacher_structured_evidence_runtime.py`. Preserve v1/v2 manifests and captures; add a v3 candidate manifest changing only the structured Teacher prompt binding. Keep schema/task contract versions and other manifest bindings unchanged.
4. Continue recording serialized request bytes and configured `num_ctx=4096` / `num_predict=2048` as diagnostic metadata only. No tokenizer-bound headroom, capacity, or profile claim may be inferred from bytes/characters. Do not truncate or alter input. Keep capacity/profile approval blocked pending a separately validated tokenizer/estimator and boundary evidence.
5. Run narrow prompt-builder/runtime and API benchmark contract tests. Do not run another live benchmark unless separately authorized. After approval, run exactly the same five focused cases, capture rendered results, and only then proceed to manual content review.

## Acceptance criteria

- Structured runtime prompt explicitly teaches candidate ID and scope/action semantics; legacy prompt and Student/Admin behavior remain unchanged.
- Manifest/runtime/runner agree on `tea-class-evidence-v3` and the same `teacher-evidence1` / `structured-evidence-v1` tuple.
- Prompt attention-group choices derive only from the request catalog and satisfy reference/scope/ownership/group membership before model generation.
- A separately authorized focused screen passes schema and semantic validation, has zero reference violations, and produces rendered results before manual content review proceeds.
- Teacher application dispatch remains fail-closed; no capacity or dispatch approval is implied.

## Plan Review Gate

`APPROVED` — fresh independent read-only review approved the v3 revision on 2026-12-15. It confirmed deterministic whole-student chunking within schema bounds, disjoint student ownership across options, value-aware recommendation admissibility, preserved v1/v2 artifacts, and separate authorization before another live benchmark.
