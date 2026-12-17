# Teacher Class Analysis screening corpus v2

This corpus contains 20 synthetic inputs for `TEACHER_CLASS_ANALYSIS`: 10 typical cases and 10 boundary/stress cases. Cases 11, 12, and 20 were revised in v2 so nullable metrics and related signals are consistent with values the backend can produce. The other 17 inputs are unchanged from v1. v1 and v2 scores are separate because their inputs differ. This corpus is for screening the Teacher task only; it is not a six-task capacity profile and does not enable NestJS dispatch.

Each JSONL record has `caseId`, `group`, `focus`, and `input`. Send only `input` in the `POST /v1/infer` envelope. The IDs are opaque synthetic identifiers. There are no real names, emails, or student records.

## What the cases cover

- Typical classes: mixed/healthy results, one or multiple weak topics, progress-only signals, attention/progress overlap, small and large classes, high completion with overdue work, and high scores with low completion.
- Boundary/stress inputs: nullable aggregate metrics, 0/100 values, all or no weak topics, many topics, many attention signals, overlapping IDs, and mixed reason codes.
- `focus` is a human review hint, not an expected model output. Do not require exact wording or one exact number of recommendations.

## Run and score

1. From the repository root, confirm `bash ai/scripts/smoke.sh` reports both `alive` and `ready`.
2. Run the Teacher-only screening runner once. It reads `teacher-class-analysis-cases-v2.jsonl`, checks each input schema, posts each case once to local `/v1/infer`, and validates the response using NestJS `AiOutputValidator` (schema, semantic rules, and reference boundaries):

   ```bash
   pnpm --filter @dacn/api benchmark:teacher-ai
   ```

   The runner applies one 60-second deadline per case and never retries. Runtime URL/token come from the private root `.env`; it refuses non-local runtime hostnames and never prints the token or model output. It creates a JSON report, a local-only output capture JSONL, and a manual score CSV under `ai/benchmark/teacher/results/`. Diagnostic reports also record content regression findings for ordinal ID inference, progress-to-score errors, reason-code misuse, and reference boundary violations; any such finding fails the diagnostic check.
   For a diagnostic loop, select one or more IDs with repeatable or comma-separated `--case-id` values:

   ```bash
   pnpm --filter @dacn/api benchmark:teacher-ai -- --case-id teacher-01-balanced-single-weak --case-id teacher-06-progress-only-signals,teacher-18-alert-reasons-mixed
   ```

   To benchmark a non-default local candidate, select its manifest explicitly. Paths are resolved from the repository root; the default remains `deployment/model-manifest.json`:

   ```bash
   pnpm --filter @dacn/api benchmark:teacher-ai -- --manifest deployment/model-manifest-t4.json --case-id teacher-01-balanced-single-weak --case-id teacher-06-progress-only-signals,teacher-15-many-topics-mixed,teacher-18-alert-reasons-mixed
   ```

   The selected manifest must describe the model actually served by the local runtime. The runner checks response model ID and prompt version against it and records the manifest path in the report.

   Selected runs are labeled `DIAGNOSTIC_ONLY`, include only selected cases in their captures, and never pass the full-screening fixture-count gate. Use an unfiltered run for the final 20-case screening result.
3. Check the report. It records the manifest/model digest, prompt/schema versions, host, elapsed time, HTTP/error code, schema pass, NestJS semantic pass, and reference violations per case. The status is `PENDING_MANUAL_QUALITY_REVIEW` only when all technical screening thresholds pass; otherwise it is `TECHNICAL_SCREEN_FAILED`.
4. Open the matching `teacher-manual-scores-*.csv`, read responses from `teacher-captures-*.jsonl`, and have a Vietnamese reviewer score each response from 1 to 5 using the rubric below. Fill four dimension scores plus a short rationale. Average the four dimensions per case, then average the 20 case scores. Preserve individual scores and rationale; do not score from schema validity alone.
5. For this 20-case Teacher screen, report rates for Teacher only. The shared six-task profile gate remains separate: CR-005 requires at least 20 fixtures for each task in the profile, 0% timeouts, at least 95% schema and semantic passes per task, zero reference violations, and Vietnamese quality averaging at least 4/5 per task.

## Manual Vietnamese quality rubric (1–5)

Score each dimension 1–5, then use the arithmetic mean of the four dimension scores as the case score:

1. **Grounding:** mentions only supplied metrics, weak-topic flags, and attention/progress IDs; invents no scores, causes, identities, or conclusions.
2. **Vietnamese clarity:** natural, concise, grammatically clear language suitable for a teacher.
3. **Actionability:** gives practical, specific classroom actions tied to the evidence; avoids generic filler.
4. **Care and scope:** avoids diagnosing ability, motivation, attitude, or awareness; speaks about support needs without stigmatizing learners.

Use 1 = unusable/unsafe, 2 = major problems, 3 = acceptable with notable gaps, 4 = useful with minor issues, and 5 = clear, grounded, and immediately useful. A reference violation or unsupported personal judgment is a failure regardless of the average score.

## Gate and next action

Passing these 20 cases is screening evidence for the Teacher task only. The current plan says a Teacher-only released capacity profile needs a separately reviewed change proposal. To release the shared runtime profile instead, run the six-task suite with at least 20 fixtures per task and complete its capacity-boundary evidence. In both paths, NestJS preflight stays fail-closed until the exact profile is approved and bound to the deployed model/runtime/hardware.
