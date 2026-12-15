# Teacher structured-evidence profile review

**Capacity decision: NOT APPROVED. Development dispatch exception: owner-approved CP-008 (2026-12-15).** The 20-case Teacher technical screen passes. Manual quality scoring, shared six-task capacity evidence and tokenizer/estimator binding remain open. Production dispatch remains unapproved. CP-008 separately permits Teacher-only development dispatch on `dacn` with `TEACHER_AI_DEV_ENABLED=true`, without claiming a certified profile. See [owner approval](releases/CP-008/Project_Owner_Approval_Record_CP-008_2026-12-15.md) and [runbook](ai-runtime/Teacher_AI_Development_CP008_Runbook.md). The following screening evidence and certification requirements are retained; CP-008 is the scoped exception to their pre-dispatch gate.

## Exact candidate screened

- Manifest: `deployment/model-manifest.teacher-structured-evidence-v3-candidate.json`
- Task tuple: `TEACHER_CLASS_ANALYSIS` / `structured-evidence-v1` / `teacher-evidence1` / `tea-class-evidence-v3`
- Model: `qwen2.5:7b-instruct-q4_K_M`, digest `845dbda0ea48ed749caafd9e6037047aa19acfcfd82e704d7ca97d631a0b697e`
- Runtime: Ollama `0.40.15`; options `temperature=0.2`, `top_p=0.9`, `num_ctx=4096`, `num_predict=2048`
- Host observation: GIGABYTE G5 KF, 15.7 GiB RAM, NVIDIA RTX 4060 Laptop, 8,188 MiB VRAM
- Manifest capacity field: `NONE`

These values bind the screening run. They do not by themselves establish input capacity.

## Latest Teacher technical screen

Report `ai/benchmark/teacher-structured/results/teacher-evidence-report-2026-12-15T07-41-51-972Z.json`; captures `ai/benchmark/teacher-structured/results/teacher-evidence-captures-2026-12-15T07-41-51-972Z.jsonl`.

- 20/20 cases; schema 100%; semantic 100%; zero timeouts, reference violations, and render violations.
- Request payload size was 435–4,533 bytes (median 1,087); these are byte counts, not token counts.
- Latency was 2.17–8.33 seconds for this fixture run. This does not establish near-limit capacity.
- Report status is `PENDING_MANUAL_QUALITY_REVIEW`; the official five-dimension CSV now contains provisional AI-assisted scores, not owner-confirmed manual quality approval.
- Initial render audit found metrics/references/null handling aligned with evidence. Review relevance/actionability of `teacher-03-healthy-no-flags` (class-progress review at 92% completion and zero overdue tasks) and the generic class-support recommendation repeated across cases.

## Why capacity is still open

AI Contract v1.0 §§15.4/17 and approved CR-005 require one immutable profile bound to the exact model, tokenizer/estimator, contract, active prompt versions, runtime/options, and hardware. Required evidence includes context window, reserved output, measured prompt/schema overhead per task, safety margin, reproducible token-budget method, near-budget capacity fixtures (including large collections and oversized scalar text where applicable), and the six-task conformance workload.

The current evidence does not provide a `tokenizerId`, a NestJS tokenizer or benchmarked conservative estimator, prompt/schema overhead tokens, validated input budgets, or the required capacity-boundary results. The Teacher 20-case screen covers only one of six tasks and its largest request is not a proven near-budget fixture. Do not infer capacity from request bytes or latency.

## Required decisions

1. Human owner reviews, confirms or edits the provisional entries in official CSV `ai/benchmark/teacher-structured/results/teacher-evidence-manual-review-2026-12-15T07-41-51-972Z.csv`: five scores per case, rationale, no hard failures, and at least 4/5 per-task quality average. The duplicate draft is at `docs/implementation/Teacher_Structured_Evidence_Manual_Review_AI_Draft.csv`; neither file records owner approval.
2. Produce/review the complete six-task profile evidence: at least 20 real-model fixtures per task, 0% timeouts, at least 95% schema and semantic passes per task, zero reference violations, manual quality at least 4/5 per task, NestJS required-content checks, and capacity-boundary evidence. Bind tokenizer/estimator, actual budgets and all task prompt versions to a new `capacityProfileVersion`.
3. Record a separate project-owner capacity/profile approval against that exact evidence and profile version.
4. For certified/production deployment, record a separate application-dispatch approval and bind dispatch/preflight to the approved profile. Outside the scoped CP-008 development exception, keep Teacher dispatch fail-closed until then.

Plan Review Gate and benchmark inference permission do not substitute for items 3 or 4. CR-005 portability approval is not capacity approval. A change from prompt v1/v2 to v3 also requires the profile to bind the active v3 prompt.

## Authorities

- `docs/baseline/AI_Contract_v1.0_baseline_final.md`, §§15.4 and 17.
- `docs/implementation/releases/CR-005/AI_Contract_Runtime_Portability_Supplement_v1.0_approved.md`, §§5–6.
- `docs/implementation/releases/CR-005/Change_Request_CR-005_v1.0_approved.md`, AI Conformance/Capacity and release gates.
- `apps/api/src/ai/ai-capacity-preflight.ts`; dispatch remains fail-closed.
