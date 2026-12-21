# Teacher generation reference constraints — 2026-12-15

## Scope and implementation

User requested backend-derived Teacher ID constraints, unchanged contract/NestJS validators, no generated-JSON repair, and verification in the order case 11 → six cases → full 20 cases. The user delegated subset selection; selected cases are 01, 06, 11, 15, 18, 20.

Trace: AI Contract v1.0 §11.3; UC-TEA-005/006; FR-TEA-004/005/006; BR-007/018/026/035; API-TEA-ANALYSIS-001; SCR-TEA-005. Public API, UI and business behavior are unchanged.

- `ai/app/tasks/teacher_generation.py`: creates a per-request deep copy of the released schema. Topic enums use only backend `weakTopic=true` IDs. Both student reference enums use the ordered, deduplicated union of `needsAttentionStudents` and `progressWarnings`. Empty sets produce `maxItems=0` on the respective reference arrays, with no empty enum.
- `ai/app/main.py`: selects this schema for Teacher after input validation and before prompt/generation.
- `ai/app/engine/ollama.py`: sends the schema in Ollama's `format` for Teacher, alongside the already-supported Student learning analysis task. Other tasks retain their prior format.
- `ai/tests/test_teacher_generation.py` and appended transport tests in `ai/tests/test_runtime_contract.py`: exercise known/unknown IDs, empty sets, overlapping IDs, authoritative weak flags rather than score inference, request isolation, provider format selection and unchanged invalid-object pass-through with one call.

The runtime does not validate or repair generated task output. NestJS remains authoritative. No schema, validator, corpus, model manifest, generation budget or prompt-version change was made in this task. Existing unrelated workspace changes were preserved. Independent plan review and scoped code review found no blocking issue.

## Verification

| Check | Result |
|---|---|
| New regression tests before production change | Expected RED: 6 failed, 47 passed |
| WSL `ai/.venv/bin/python -m pytest -q` from `ai/` | PASS: 57 tests; existing Starlette/AnyIO deprecation warning |
| WSL `ai/.venv/bin/ruff check app tests` from `ai/` | PASS |
| `pnpm --filter @dacn/api test -- teacher-ai-benchmark.spec.ts ai-output.validator.spec.ts` | PASS: 41 tests |
| `pnpm lint` | PASS (Turbo reused unchanged web cache) |
| `pnpm typecheck` | PASS (Turbo reused unchanged web/contracts caches) |
| `pnpm build` | PASS (API rebuilt; unchanged web cache reused) |
| `pnpm test` | FAIL: 315 API tests passed, 1 existing registry-version expectation failed; web 133 passed from cache |
| `pnpm verify:baseline` | Cannot run natively: Windows lacks sha256sum. WSL raw checksum check fails all 12 CRLF files; read-only LF normalization matches all 12 manifest hashes. No baseline files edited. |
| Released schema / validator / corpus before-vs-after SHA256 | PASS: bytes unchanged |
| DB integration / browser E2E | NOT RUN: no DB, public API, transaction or browser-flow changes in this delta |

The pre-existing failing test is `apps/api/src/ai/ai-task.registry.spec.ts:21`: it expects `tea-class-analysis-v1`, while the already-modified registry uses `tea-class-analysis-candidate-v8`. Neither the registry nor this expectation was altered here.

## Real inference evidence

Model: `qwen2.5:7b-instruct-q4_K_M`, digest `845dbda0ea48ed749caafd9e6037047aa19acfcfd82e704d7ca97d631a0b697e`, existing RTX 4060 Laptop configuration, `num_ctx=4096`, `num_predict=2048`, temperature 0.2, top_p 0.9. Only the runtime service was rebuilt/restarted; Ollama and model data were preserved.

All commands use `pnpm --filter @dacn/api benchmark:teacher-ai -- --manifest deployment/model-manifest.teacher-7b-4060.json` plus the selection below.

1. `--case-id teacher-11-null-class-average`: PASS, 3734 ms, schema/semantics pass, no reference violation. `weakTopics`, `progressIssues`, `attentionGroups` are all empty. Report/capture suffix: `2026-12-14T21-50-01-312Z`.
2. `--case-id teacher-01-balanced-single-weak,teacher-06-progress-only-signals,teacher-11-null-class-average,teacher-15-many-topics-mixed,teacher-18-alert-reasons-mixed,teacher-20-nulls-and-overlap`: PASS diagnostic gate, 6/6 schema and semantic passes, no timeout/reference violation/content-regression finding. Latencies 2814–13855 ms. Report/capture suffix: `2026-12-14T21-50-17-698Z`.
3. No `--case-id` (full 20 cases): PASS technical/reference screening, 20/20 schema and NestJS semantic passes, zero timeout/reference violations. Latencies 3467–25571 ms, mean 7864.8 ms. Report/capture suffix: `2026-12-14T21-51-14-358Z`. Runner status is `PENDING_MANUAL_QUALITY_REVIEW`, not overall quality approval.

Artifacts are under `ai/benchmark/teacher/results/` with `teacher-screen-<suffix>.json`, `teacher-captures-<suffix>.jsonl` and matching manual-score CSVs. Existing reports and the corpus were retained.

The six-case capture still contains a narrative grounding error: case 01 calls a weak topic's average the class average below 60, although classAverageScore is 72.4. Case 20 omits a weak topic; the contract does not require exhaustive listing. ID constraints do not guarantee narrative accuracy. These observations do not invalidate the reference-safety result and must not be presented as a Vietnamese-quality pass.

The full run records `REASON_CLAIM_MISMATCHES_GROUP_IDS` in cases 09 and 16. Case 09 combines differently flagged students with an ambiguous “this student / the other student” description. Case 16 applies a below-60-and-overdue claim to a group whose members do not all share both reasons. These are narrative issues even though the IDs themselves are valid. Manual inspection also found the class/topic-average confusion in case 01 and unsupported expected-vs-actual progress wording in case 04. The full runner's technical gate does not include these content findings; its exit code 0 must not be interpreted as content approval.

Manual quality scoring was not completed; the generated CSV remains unscored. No claim of a >=4/5 Vietnamese quality score or capacity-profile approval is made. Narrative corrections require separate work; no output was repaired to hide these findings.

## Reproduction binding

Prompt version remains the existing `tea-class-analysis-candidate-v8`. The following SHA256 values identify the changed generation implementation for these runs:

- `ai/app/tasks/teacher_generation.py`: `966c692c68fafca61d31184a880d6cee6f8566b705f9e4db18c93c183bec8fd7`
- `ai/app/engine/ollama.py`: `c7df3cb883522dc7d26710722ee0d7d958b3754935e0ee7a7a1f93d59e385d80`
- `ai/app/main.py`: `9785826cdf71ffbd23320adaf47e0560ef60b168bc00d960fba60e28cc4fb0f8`
- Corpus v2 raw-file SHA256 (CRLF checkout): `0dbfded504ab4a928fa3df756b557285a97ab9876e040c2342da6dd8c18b70b4`. Benchmark hashes its LF-normalized corpus as `a8f0da10f8b676eb49430dfaf2a830b48aee671cf4e19594327860cc2ed86ec0`.

This is Teacher screening evidence only, not a released capacity profile. NestJS preflight was not changed.
