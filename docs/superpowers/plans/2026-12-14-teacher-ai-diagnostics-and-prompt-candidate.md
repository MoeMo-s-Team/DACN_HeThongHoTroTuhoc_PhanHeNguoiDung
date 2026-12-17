# Teacher AI diagnostics and prompt candidate plan

## Goal and boundaries

- Preserve the approved v2 corpus byte-for-byte and retain the 14:50 benchmark report, captures, and 2.46/5 manual score as baseline evidence.
- Add an explicit diagnostic mode to the Teacher benchmark runner so selected `caseId` values can be run without treating a subset as a 20-case screening pass.
- Evaluate the available local model candidate and improve the Teacher runtime prompt only where the active contract already defines the behavior: opaque student IDs, progress-vs-score semantics, exact backend reason-code meanings, and weak-topic ID allowlisting.
- Do not require exhaustive `weakTopics` output in this implementation. AI Contract 1.0 limits topic IDs to backend-flagged topics but does not require listing every flagged topic. Treat an exhaustive-list requirement as a separate change proposal if needed.
- Keep Teacher API preflight and dispatch unchanged and fail-closed.

## Traceability and authority

- `FR-TEA-005/006`, `UC-TEA-005/006`, `BR-018`, and `AI Contract 1.0 §11` govern class analysis, recommendations, attention reasons, opaque IDs, and weak-topic references.
- The contract explicitly allows only input topics with `weakTopic=true` in `weakTopics`; it does not specify completeness. No completeness validator or prompt requirement will be added here.
- The Release 1 schema and REST API remain unchanged. `apps/api` remains the authority for semantic/reference validation and preflight.

## Steps

1. Add `--case-id <id>` repeatable selection (and comma-separated values) to the benchmark runner. Validate IDs against the full v2 corpus, label subset runs `DIAGNOSTIC_ONLY`, and preserve the existing full-20 screening thresholds and status for unfiltered runs.
2. Add runner unit tests for selection parsing, unknown/duplicate IDs, diagnostic status, and the unchanged 20-case gate. Add diagnostic content checks for ID-as-ordinal wording, progress described as a score, and unsupported reason-code claims. Extend reference-boundary tests for topic IDs outside the backend allowlist and duplicate/unknown student IDs.
3. Strengthen only the contract-aligned Teacher prompt: explicitly treat student IDs as opaque technical references, progress values as percentages rather than scores, and map the three reason codes to their exact meanings without inferring causes. Keep weak-topic IDs restricted to the backend allowlist without requiring exhaustiveness.
4. Add prompt-construction regression tests for those constraints. Do not add unsupported output requirements or alter output schemas.
5. Run the diagnostic subset covering identity, progress, mixed reason codes, and weak-topic references. Review outputs against input/focus, reject model candidates that fail latency/technical gates, and adjust the prompt candidate only within the existing contract.
6. Once those diagnostic errors are addressed, run the full v2 corpus once with the candidate prompt and same model. Manually score all 20 captures in that run's new CSV; retain all prior artifacts.
7. Report the full-suite technical results and manual average against 4/5. Do not call Teacher API, disable preflight, alter v2, or claim profile approval.

## Verification

- Focused Jest tests for benchmark runner selection and reference-boundary helpers.
- Focused Python contract tests for Teacher prompt construction.
- Diagnostic local-runtime run on selected v2 case IDs.
- Final local-runtime run with all 20 v2 cases and manual rubric scoring.
- Confirm corpus v2 checksum is unchanged and API preflight code/config was not changed.

## Risks and limits

- A diagnostic subset is not screening evidence and must be labeled accordingly.
- Prompt changes can improve instruction clarity but cannot guarantee model compliance.
- If manual quality still depends on exhaustive weak-topic enumeration, stop and draft a change proposal because that completeness requirement is not in the current AI Contract.
- The benchmark remains screening evidence only; model capacity/profile approval remains separate.

## Plan Review Gate

**Verdict: Approved.** The plan preserves the 20-case screening gate, clearly labels subset runs as diagnostic, keeps API preflight unchanged, and limits prompt changes to behavior already stated in AI Contract 1.0. The current contract does not require exhaustive weak-topic listing, so the plan correctly excludes a completeness rule and routes that need to a change proposal. Repository paths and existing runner/tests were inspected. The designated reviewer agent could not run because the agent service reported its usage limit; the parent completed the workflow's read-only fallback review.

After an installed Qwen3 4B candidate failed the diagnostic time limit, the parent re-reviewed this scope change. The candidate will be rejected on those technical results; the current candidate path returns to the pinned Qwen2.5 model with a revised contract-aligned prompt. This does not change the approved behavior or the v2 corpus.

The Qwen3 candidate was also retried with an 8K context and 1024-token cap and remained over the 60-second per-attempt limit on several representative cases. The plan still rejects it. A further prompt revision and lightweight diagnostic finding checks remain within the reviewed boundary; neither changes exhaustive weak-topic semantics.

## Diagnostic status — 2026-12-14

- Prompt candidate v5 passed schema, semantic, and topic-reference checks on the four representative cases, but manual review found progress described as a score and reason evidence placed in the wrong output field.
- Prompt candidate v6 added field-specific instructions and expanded the regression findings. All four representative cases passed schema/semantic checks with no timeout or reference violation, but the diagnostic content gate failed all four: progress/reason field crossover remained and raw reason codes remained in output. Several responses also switched to English.
- Prompt candidate v7 removed an over-restrictive attention-group rule after checking AI Contract 1.0 §11.3. It passed schema/semantic checks and had no reference violations or timeouts, but the diagnostic content gate still failed on progress-to-score and reason-in-progressIssues errors. Manual review also found English/Chinese output and an unsupported motivation recommendation.
- Latest v7 diagnostic artifacts are `teacher-screen-2026-12-14T16-30-59-180Z.json` and the matching captures under `ai/benchmark/teacher/results/`. The content gate failed on cases 15 and 18; cases 01 and 06 had no finding from these targeted regression checks, though their narrative output still needs Vietnamese quality review.
- Do not run the full 20-case suite for v7. No candidate has addressed the main content errors. The v2 corpus and the 14:50 2.46/5 evidence remain unchanged.
- The next candidate should evaluate a different model/runtime approach rather than another wording-only patch. Keep the full-suite run for the first candidate that passes the representative content checks. No exhaustive weak-topic requirement, schema change, or preflight change was made. The contract permits attention group IDs from backend-supplied attention or progress-warning sets, so the diagnostic gate does not reject progress-warning IDs in attentionGroups by itself.
