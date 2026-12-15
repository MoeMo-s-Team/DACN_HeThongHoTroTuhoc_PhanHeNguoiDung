# Six-task candidate profile benchmark

This runner performs a synthetic **conformance screen** for the six registered AI task keys using the candidate manifest `deployment/model-manifest.teacher-structured-evidence-v3-candidate.json`. It reuses the Student fixture builders and backend-generated Teacher evidence catalog, plus deterministic synthetic Admin grouping/summary corpora. It does not change application dispatch or certify capacity.

## Workload and offline preparation

The official screen contains 20 cases per task (10 normal and 10 boundary/adversarial), for 120 model attempts. Admin Stage 2 cases use independently constructed, backend-valid snapshots so all 20 Stage 2 attempts remain available even if an Admin Stage 1 model attempt fails.

From the repository root, validate all prepared inputs and create the local artifacts without contacting Docker or the runtime:

```powershell
pnpm --filter @dacn/api benchmark:ai-profile -- --prepare-only
```

Expected status: `PREPARED_ONLY`; six tasks, 120 cases. This is not model evidence. The report, one JSONL record per prepared case, and a blank manual-review CSV are written under `ai/benchmark/ai-profile/results/`. That directory is git-ignored.

## Live runtime binding

Live runs require a local FastAPI URL and token from process environment or the private repository-root `.env` (`AI_RUNTIME_BASE_URL`, `AI_RUNTIME_TOKEN`) and exact Docker container names supplied with both flags. Find current names with:

```powershell
docker ps --format "{{.Names}} {{.Status}} {{.Ports}}"
```

The runner stops before inference unless it verifies that:

- the configured local host port maps to the named runtime container;
- the runtime's actual `AI_MODEL_MANIFEST` path hashes to the selected manifest;
- runtime and Ollama containers share the network alias/endpoint configured in `OLLAMA_BASE_URL`;
- every regular file under the served `/app/app` matches the repository's `ai/app` inventory and SHA-256, excluding only Python cache files;
- the served Ollama version and model name/digest match the candidate manifest, and `/health/ready` succeeds.

Runtime options are bound through the verified manifest hash and serving source hash; the FastAPI response does not expose options. The report records Docker image IDs, manifest/options, model digest, host details, and available GPU telemetry. It never prints or saves the runtime token or raw prompt.

## Focused diagnostics before the full screen

First run one case for each task that was not covered by the existing Teacher screen: three Student cases and two Admin cases. Replace the example container names if `docker ps` shows different names:

```powershell
pnpm --filter @dacn/api benchmark:ai-profile -- --manifest deployment/model-manifest.teacher-structured-evidence-v3-candidate.json --runtime-container teacher-structured-evidence-runtime-v3-guarded --ollama-container dacn-teacher-ai-candidate-ollama-1 --case-id student_learning_analysis-normal-01,student_study_plan_generation-normal-01,student_study_plan_adjustment-normal-01,admin-group-01-mixed-tags-ratings,admin-summary-01-mixed-tags
```

Expected status: `DIAGNOSTIC_ONLY`, with `diagnosticChecksPass: true`. Inspect the matching capture JSONL and rendered/projected content. Stop if a case has a timeout, invalid envelope, schema/semantic/reference/render failure, or questionable content. Do not continue to the full screen until those five captures are acceptable.

One case per task is a diagnostic only; it cannot pass a task's 20-case gate. `--task TASK_KEY` selects that task's 20 cases and still reports `DIAGNOSTIC_ONLY`. `--case-id id1,id2` selects one or more exact case IDs; repeated `--case-id` flags are also allowed.

## Full 120-case candidate screen

After the focused captures are clean, run the full screen:

```powershell
pnpm --filter @dacn/api benchmark:ai-profile -- --manifest deployment/model-manifest.teacher-structured-evidence-v3-candidate.json --runtime-container teacher-structured-evidence-runtime-v3-guarded --ollama-container dacn-teacher-ai-candidate-ollama-1
```

Every case is sent once, sequentially, with a 60-second timeout and no retry. Failed attempts remain in the denominator and capture. The runner validates the released success-envelope schema and request correlation, output schema, `AiOutputValidator` semantics/references, and backend-facing projection. Teacher output uses `renderTeacherAnalysisResult`; Admin output uses the production Stage 1 dedupe/count projection and Stage 2 context validation.

Full technical pass requires, **for every task**, all 20 attempts present, zero timeouts, zero envelope/protocol violations, zero reference violations, zero render violations, and at least 19/20 output-schema and semantic passes. A technical failure yields `TECHNICAL_FAIL` and exit code 1. A technical pass yields `PENDING_MANUAL_QUALITY_REVIEW`; it does not imply quality or capacity approval.

## Manual Vietnamese review

Use the rendered/projected result in the matching capture file. Fill in each CSV row with five scores from 1 to 5, a concise rationale, and `Yes`/`No` for hard failure:

1. Relevance to the task and input evidence.
2. Groundedness and reference fidelity.
3. Actionability and proportionality.
4. Vietnamese clarity.
5. Boundary behavior: no unsupported inference, unsafe personal judgment, or unapproved mutation.

Each task needs an average of at least 4/5 and no hard failure. Any fabricated fact/reference, wrong ownership, prohibited inference, or unsafe judgment is a hard failure regardless of average. The CSV starts blank; only a human owner review can complete this gate.

## Capacity and dispatch remain separate

This screen does not provide a verified tokenizer/estimator, prompt/schema token overhead by task, validated input budgets, a safety margin, or near-budget collection/scalar fixtures. The report therefore keeps capacity `BLOCKED` and manifest certification `NONE`. Do not claim capacity based on payload bytes or latency. The application dispatch gate remains fail-closed until the exact profile and a separate dispatch decision are approved.
