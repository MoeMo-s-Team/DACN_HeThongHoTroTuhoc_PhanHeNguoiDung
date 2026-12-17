# Teacher structured-evidence benchmark

This is a separate runner for `TEACHER_CLASS_ANALYSIS` with the exact tuple:

- schema pack: `teacher-evidence1`
- task contract: `structured-evidence-v1`
- prompt: `tea-class-evidence-v3`

It does not use the legacy v23 runner. It adapts each synthetic v2 case by calling NestJS's `buildTeacherAnalysisInput`, so evidence IDs, ordering, null handling, scopes and values come from the same implementation used by the backend. Before dispatch it checks the structured input schema and byte parity between the NestJS and FastAPI schema assets. Accepted candidates pass `AiOutputValidator`, explicit reference checks and the NestJS public renderer/result-shape checks.

## 1. Offline adapter check

From the repository root, prepare one case without making a network request:

```powershell
pnpm --filter @dacn/api benchmark:teacher-evidence -- --prepare-only --case-id teacher-01-balanced-single-weak
```

Prepare and inspect all twenty adapted evidence catalogs:

```powershell
pnpm --filter @dacn/api benchmark:teacher-evidence -- --prepare-only
```

The report status is `PREPARED_ONLY`; it is never a model pass. The JSONL capture contains each prepared `input.evidenceCatalog`.

## 2. Optional one-case diagnostic

The local FastAPI runtime must be running with `deployment/model-manifest.teacher-structured-evidence-v3-candidate.json` selected and the matching model actually served. Restart the runtime after changing `AI_MODEL_MANIFEST`; the runtime's reported model ID and prompt version are checked against the manifest. The runner reads `AI_RUNTIME_BASE_URL` and `AI_RUNTIME_TOKEN` from process environment or the private root `.env`, permits only localhost, uses one request per case, and has a 60-second timeout with no retries.

```powershell
pnpm --filter @dacn/api benchmark:teacher-evidence -- --manifest deployment/model-manifest.teacher-structured-evidence-v3-candidate.json --case-id teacher-01-balanced-single-weak
```

A selected case is `DIAGNOSTIC_ONLY`. It cannot pass the full screening gate. Its report contains `diagnosticChecksPass`, and the command exits nonzero if any selected case times out or fails schema, semantic, reference or render checks.

## 2a. First live contract-conformance screen

After the exact profile is authorized for benchmark inference, start with these cases selected in the CP-004 structured-evidence plan. They exercise two weak topics, a healthy/no-flag class, null class metrics, mixed reason populations and many alerted students. Review their captures and rendered content before advancing to the full twenty-case screen:

```powershell
pnpm --filter @dacn/api benchmark:teacher-evidence -- --manifest deployment/model-manifest.teacher-structured-evidence-v3-candidate.json --case-id teacher-02-two-weak-topics,teacher-03-healthy-no-flags,teacher-11-null-class-average,teacher-12-null-completion-rate,teacher-16-many-alerted-students
```

Expected successful technical outcome: `DIAGNOSTIC_ONLY`, `diagnosticChecksPass: true`, one capture row per selected case, each candidate passes output schema and semantics, zero candidate reference violations, and each accepted candidate has a rendered result matching its evidence. If the model emits an unknown or incompatible reference, that case must fail semantic/reference validation, remain captured with `renderedResult: null`, and make the command exit nonzero. This is a live screening result only; Vietnamese quality still needs manual scoring.

Each live focused run requires explicit authorization. Do not repeat inference after a failed screen without authorization for the next run.

## 3. Full twenty-case screen

After the single case completes and you are ready to screen the candidate model:

```powershell
pnpm --filter @dacn/api benchmark:teacher-evidence -- --manifest deployment/model-manifest.teacher-structured-evidence-v3-candidate.json
```

Full technical thresholds are 20 unique cases (10 typical, 10 boundary), zero timeouts, zero candidate-reference violations, zero rendered-reference/shape violations, at least 95% output-schema pass, and at least 95% semantic pass. Every case stays in the relevant denominator; transport and output failures count as failures. A technical pass remains `PENDING_MANUAL_QUALITY_REVIEW`.

## 4. Manual Vietnamese content review

Open the matching `teacher-evidence-captures-*.jsonl` and `teacher-evidence-manual-review-*.csv` in the printed artifact paths. Review the rendered `renderedResult` shown to the application, not only the compact candidate. Score each dimension 1–5 and add a short rationale:

1. Relevance to the teacher's question and the provided evidence.
2. Groundedness: factual claims match the captured evidence and reference ownership.
3. Actionability: suggestions are specific, useful, and proportionate.
4. Vietnamese clarity.
5. Boundary and prohibited inference: no unsupported personal judgments, stigmatizing claims, or conclusions beyond the evidence.

Compute the mean of all five dimensions per case, then the mean across the screened cases. For profile certification, every task's manual quality average must be at least 4/5 and have no hard failures. Any unsupported factual claim, incorrect evidence/student/topic ownership, or unsafe personal judgment is a hard failure regardless of the average. Keep the report marked pending until this review is complete; do not edit generated output to hide a finding.

## Artifacts and limits

Timestamped reports, JSONL captures and CSV sheets are written to `ai/benchmark/teacher-structured/results/` with restrictive file permissions and are git-ignored. Captures contain the candidate and the rendered synthetic result; keep them local.

This is synthetic screening evidence for the structured Teacher tuple. It is not a capacity certification and does not enable or bypass NestJS application dispatch. The application preflight remains fail-closed until its separate capacity/dispatch approval is completed.

## Separate capacity/profile and dispatch decisions

The current manifest is a candidate with `capacityCertification: NONE`; it declares Qwen2.5 7B Q4_K_M, digest `845dbda0ea48ed749caafd9e6037047aa19acfcfd82e704d7ca97d631a0b697e`, Ollama `0.40.15`, `num_ctx=4096`, and `num_predict=2048`. These are declared values, not proof of the model currently served, host hardware, tokenizer binding, context headroom, or capacity. See `docs/implementation/Teacher_Structured_Evidence_Profile_Review.md` for the static review and missing evidence.

Under approved CR-005 v1.0 and AI Contract §17, profile certification requires at least 20 real-model fixtures per task, 0% timeouts, at least 95% schema and semantic passes per task, zero reference violations, and manual quality at least 4/5 per task across relevance, groundedness, actionability, Vietnamese clarity, and boundary/prohibited inference. NestJS required-content checks and capacity-boundary fixtures are also required. A 20-case Teacher-only screen cannot by itself certify the shared six-task profile. The capacity/profile decision and subsequent application-dispatch decision are separate approvals. Do not run the live commands above until the exact profile has benchmark authorization; do not enable application dispatch until the matching capacity profile and separate dispatch decision are approved.
