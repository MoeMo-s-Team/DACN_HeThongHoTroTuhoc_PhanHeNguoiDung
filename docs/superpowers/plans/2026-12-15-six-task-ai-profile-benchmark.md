# Six-task AI profile benchmark implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a reusable real-model conformance workload and runner for all six registered AI tasks, with reproducible binding, per-case captures, backend validation/projection, focused diagnostics, and human-review artifacts.

**Architecture:** Reuse Student fixtures and Teacher's backend evidence adapter, add deterministic Admin Stage 1/2 corpora, and run them through one NestJS-owned profile benchmark library and CLI. The candidate manifest binds the six task prompt/schema tuples; the runner verifies the served Docker/runtime/model artifacts before live inference, makes one 60-second attempt per case without retry, and keeps conformance separate from capacity approval and application dispatch.

**Tech Stack:** TypeScript, NestJS AI task registry and `AiOutputValidator`, Ajv 2020, existing FastAPI/Ollama runtime, Jest, pnpm/tsx.

**Spec:** Approved `docs/implementation/releases/CR-005/AI_Contract_Runtime_Portability_Supplement_v1.0_approved.md` §6; `docs/baseline/AI_Contract_v1.0_baseline_final.md` §§15.4 and 17; current six-task registry and candidate manifest.

## Traceability

- Student learning analysis: `UC-STU-004 / FR-STU-004 / BR-034,035,041 / API-STU-ANALYSIS-001`.
- StudyPlan generation: `UC-STU-005 / FR-STU-005 / BR-021,035,037 / API-STU-PLAN-001`.
- StudyPlan adjustment: `UC-STU-009 / FR-STU-009 / BR-028,035,036 / API-STU-ADJUST-001`.
- Teacher analysis: `UC-TEA-005/006 / FR-TEA-005/006 / BR-007,018,026,035 / API-TEA-ANALYSIS-001`.
- Admin grouping and summary: `UC-ADM-004/005 / FR-ADM-004/005 / BR-008,013,014,015,042,043 / API-ADM-ANALYSIS-001`.
- This changes internal benchmark tooling only; no public API, observable UI, or frozen business behavior changes.

## Global Constraints

- Keep the R3 baseline read-only; CR-005 v1.0 applies only in its approved scope.
- Each task has at least 20 real-model conformance fixtures, at least 10 normal and 10 boundary/adversarial; 20 cases make the per-task 95% gates at least 19/20.
- Each live attempt has a 60-second timeout and no retry. Failed attempts remain in all applicable denominators and captures.
- Conformance screening does not certify capacity or authorize application dispatch; dispatch stays fail-closed.
- Do not equate payload bytes with tokens, truncate authoritative inputs, persist credentials, or print raw prompts/responses to console.
- Preserve existing uncommitted work; only make the changes listed in this plan.

## Review Focus

- Runtime URL or Ollama URL reaches a different container — test host port mapping, Docker network membership, Ollama alias and configured `OLLAMA_BASE_URL`, as well as resolving the runtime's actual `AI_MODEL_MANIFEST` before comparing hashes.
- Runtime/model/schema/prompt tuple drift — test each binding mismatch fails before any inference call.
- Admin cases are superficially 10+10 but too similar — test scenario labels cover mixed tags/ratings, sparse and empty groups, many groups, long feedback text, conflicting themes and prompt-injection text.
- Admin Stage 1 duplicate IDs or empty groups — test projection matches service behavior (deduplicate IDs, drop empty groups, recompute count); validate Stage 2 assembled output separately with its own fixture snapshot.
- Success envelope has wrong contract/request correlation — test contractVersion, requestId and task are checked before accepting output.
- Candidate reference violation or render mismatch — test case is rejected, captured, and remains in the denominator.
- Focused Student/Admin diagnostic failure — stop before starting the full 120-case screen.

---

### Task 1: Extract Admin issue-group projection

**Files:**
- Create: `apps/api/src/admin/admin-feedback-analysis.ts`
- Modify: `apps/api/src/admin/admin-feedback.service.ts`
- Test: `apps/api/src/admin/admin-feedback-analysis.spec.ts`
- Modify tests: `apps/api/src/admin/admin-feedback.service.spec.ts`

**Interfaces:**
- Produce `projectAdminIssueGroups(groups: Array<{ title: string; summary: string; feedbackIds: string[] }>): Array<{ title: string; summary: string; feedbackIds: string[]; count: number }>`.
- The production service and benchmark both call this helper; it preserves existing deduplication order and empty-group removal.

- [ ] Add tests for duplicate feedback IDs across groups, repeated IDs within a group, empty groups after filtering, stable first-seen order, and recomputed counts; run `pnpm --filter @dacn/api test -- admin-feedback-analysis.spec.ts` and confirm RED because helper is absent.
- [ ] Implement the pure helper and replace the inline projection in `AdminFeedbackService.analyze`.
- [ ] Run `pnpm --filter @dacn/api test -- admin-feedback-analysis.spec.ts admin-feedback.service.spec.ts`; expect PASS and unchanged public result behavior.

### Task 2: Add deterministic Admin benchmark corpora and profile fixture adapter

**Files:**
- Create: `ai/benchmark/admin/admin-feedback-grouping-stage1-cases-v1.jsonl`
- Create: `ai/benchmark/admin/admin-feedback-summary-stage2-cases-v1.jsonl`
- Create: `apps/api/src/ai/profile-benchmark.fixtures.ts`
- Test: `apps/api/src/ai/profile-benchmark.fixtures.spec.ts`

**Interfaces:**
- Produce `buildProfileBenchmarkFixtures(): Array<{ task: AiTaskKey; caseId: string; kind: 'normal' | 'boundary'; focus: string; input: Record<string, unknown> }>`.
- It returns exactly 20 unique cases/task in `AI_TASK_KEYS` order; Student fixture data and Teacher evidence input come from existing implementations/adapters.
- Admin Stage 2 fixtures are independent, schema-valid inputs with stable synthetic feedback IDs and deterministic reference groupings, so Stage 2 still has 20 attempts if a separate Stage 1 candidate fails.
- Admin corpus focus labels must collectively cover mixed tags/ratings, sparse feedback, empty and many-group inputs, long user-generated feedback, conflicting themes, and untrusted prompt-injection text; fixtures remain synthetic and must not include real feedback.
- Offline Stage 2 fixture validation checks `totalFeedback === feedback.length`, tag statistics sum to that total and match feedback tag counts, every group count equals its ID count, IDs are known and unique across groups, and empty `issueGroups` remains valid.

- [ ] Test six-task inventory, exactly 20 cases/task, 10 normal + 10 boundary, unique IDs, deterministic output, all task input schemas, Teacher evidence-builder parity, Admin focus-label coverage, and Stage 2 total/tag/group/ID consistency (including valid `issueGroups=[]`); run `pnpm --filter @dacn/api test -- profile-benchmark.fixtures.spec.ts` and confirm RED.
- [ ] Add the two 20-line Admin corpus files and adapter; validate corpus case shape, labels, uniqueness, tag/rating values, IDs, Stage 2 reference grouping, and schemas.
- [ ] Re-run the focused fixture test; expect PASS.

### Task 3: Implement shared benchmark evaluation library

**Files:**
- Create: `apps/api/src/ai/profile-benchmark.runner.ts`
- Test: `apps/api/src/ai/profile-benchmark.runner.spec.ts`

**Interfaces:**
- Produce selector/parser helpers for `--prepare-only`, `--manifest`, optional `--task`, optional `--case-id`, `--runtime-container`, and `--ollama-container`.
- Produce injectable case evaluation and report aggregation types with per-task outcome counters.
- Use `AiOutputValidator` for all tasks. Teacher runs `renderTeacherAnalysisResult`. Admin Stage 1 candidate is validated and then passed through the shared production group projection. Admin Stage 2 candidate is validated against its independent fixture, assembled with that fixture's snapshot/projected groups, then validated with `readAnalysisContext`. Student preserves the validated API-facing output shape.

- [ ] Add failing tests for all/task/case selection, invalid/duplicate selectors, wrong task tuple, invalid output/reference rejection, capture-on-failure, renderer/context projection checks, timeout/no-retry behavior, per-task 19/20 thresholds, any envelope/protocol violation forcing `TECHNICAL_FAIL` even if schema/semantic rates meet 95%, pending manual-review status, and focused-run status; run `pnpm --filter @dacn/api test -- profile-benchmark.runner.spec.ts` and confirm RED.
- [ ] Implement pure selector/evaluator/aggregator helpers with injectable transport and filesystem boundaries; keep runtime execution and file writes outside business validators.
- [ ] Re-run the focused runner tests; expect PASS.

### Task 4: Add bound runtime verification and CLI artifact writer

**Files:**
- Create: `apps/api/scripts/benchmark-ai-profile.ts`
- Modify: `apps/api/package.json`
- Modify: `.gitignore` (append only the new local result directory rule; preserve existing user edits)
- Test: `apps/api/src/ai/profile-benchmark.runner.spec.ts`

**Interfaces:**
- Add `benchmark:ai-profile` invoking `tsx scripts/benchmark-ai-profile.ts`.
- CLI accepts the selectors from Task 3; `--prepare-only` makes no network/Docker call. Live selection requires the candidate manifest and both container IDs.
- Before inference: inspect the runtime container's actual `AI_MODEL_MANIFEST`, `OLLAMA_BASE_URL`, networks and port bindings. Require the selected localhost `AI_RUNTIME_BASE_URL` port to map to the named runtime container; require that container's configured Ollama hostname/port to resolve through a shared Docker network alias to the named Ollama container. Hash the manifest at the resolved env path against the selected file; recursively compare the complete regular-file inventory and SHA-256 for `ai/app/` against `/app/app/`, excluding only `__pycache__/` and `.pyc`; verify Ollama version and `/api/tags` model name/digest; verify runtime `/health/ready`; record host/GPU observation. Any unprovable or mismatched pre-run binding aborts before the first request.
- Live inference is sequential, one attempt/case, 60 seconds, no retries. Every selected case gets a capture even on transport or validation failure. Validate the complete success response with the registered `inference-success-envelope.schema.json`, then require exact requestId echo, task, runtime modelId and promptVersion. A per-response mismatch is a failed captured case, remains in the denominator and makes the command exit nonzero; it does not abort capture of later selected cases. Save timestamped JSON, JSONL, and manual CSV beneath `ai/benchmark/ai-profile/results/` (ignored local output).

- [ ] Add failing tests for container manifest env-path resolution (including mounted-unused-file mismatch), URL-to-container port mismatch, Ollama URL/network/alias mismatch, manifest/schema/source/model/version/prompt mismatch, readiness failure, malformed success-envelope schema and wrong contractVersion/requestId/task response correlation, capture paths/row counts, and no retry; confirm RED with the focused Jest command.
- [ ] Implement CLI binding checks and artifact writing; never print token, prompt, or raw output.
- [ ] Append `/ai/benchmark/ai-profile/results/` to `.gitignore`, then verify `git check-ignore ai/benchmark/ai-profile/results/probe.jsonl` matches the new rule.
- [ ] Re-run focused Jest tests and `pnpm --filter @dacn/api typecheck`; expect PASS.

### Task 5: Document usage, thresholds, and capacity boundary

**Files:**
- Create: `ai/benchmark/ai-profile/README.md`
- Modify: `apps/api/package.json`

- [ ] Document offline preparation, focused diagnostic, full run, required binding arguments, outputs, manual review dimensions, stop conditions, and expected statuses.
- [ ] State per-task full-screen thresholds: 20 attempts, zero timeout, response-envelope/protocol, reference, and render violations, schema and semantic pass >=95%; manual Vietnamese score >=4/5/task and no hard failure before claiming quality pass.
- [ ] State explicitly that tokenizer/estimator binding, per-task prompt/schema overhead, safety margin, and near-budget capacity fixtures are not supplied by the conformance run; capacity remains BLOCKED and dispatch remains fail-closed.
- [ ] Verify commands/examples match parser flags and README output paths.

### Task 6: Verify offline, review code, and run staged live diagnostics

**Files:** all files in Tasks 1–5.

- [ ] Run `pnpm --filter @dacn/api test -- admin-feedback-analysis.spec.ts admin-feedback.service.spec.ts profile-benchmark.fixtures.spec.ts profile-benchmark.runner.spec.ts`; expect PASS.
- [ ] Run `pnpm --filter @dacn/api typecheck`; expect PASS.
- [ ] Run `pnpm --filter @dacn/api benchmark:ai-profile -- --prepare-only`; expect `PREPARED_ONLY`, six tasks, 120 cases, 10/10 split per task, no runtime contact.
- [ ] Request a fresh read-only code reviewer to inspect the complete shared runner and corpus against this plan/contracts before live evidence is collected; fix every important finding with a failing test first and rerun the focused tests/typecheck.
- [ ] Run 5 focused live diagnostics: one case for each of the three Student tasks and two Admin tasks. Inspect captures and rendered/projected content. If binding, schema, semantics, references, required content, timeout, or content is questionable, stop; do not start the 120-case screen.
- [ ] After the focused diagnostic stop gate is clean, run the full 120-case candidate screen and inspect all captures/manual CSV. Report `PENDING_MANUAL_QUALITY_REVIEW` only if every technical threshold passes; otherwise report `TECHNICAL_FAIL` and exit nonzero. Do not claim manual quality or capacity until owner review/approval.
- [ ] After any focused-live or full-screen finding fix, run relevant tests/typecheck again; re-review fixes affecting benchmark acceptance before collecting new candidate evidence.

## Plan Review Gate

**Draft reviewed independently; functional content approved with the runtime manifest path, Admin projection reuse, focused stop gate, and explicit capacity boundary above.** Review the exact saved plan again before implementation. The reviewer and parent have not approved any capacity profile or application dispatch.
