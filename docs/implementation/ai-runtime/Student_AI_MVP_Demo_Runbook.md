# Student AI MVP Demo Runbook (Linux + NVIDIA T4)

This is an operator guide for the existing Student AI screens. The T4 candidate below changes the local model only; it does not certify capacity or authorize production deployment.

## Phase 1 on the `dacn` development database

The Project Owner approved [Student AI Functional Development Phase 1](../../proposals/change-requests/CR-Student-AI-Functional-Dacn-Development-Phase1-DRAFT.md) through 2027-01-31 23:59 Asia/Ho_Chi_Minh. This is a separate server-side mode for active, authenticated Students and their own development records. It permits custom goals, positive weekly study time, future deadlines, and valid Student-owned assessment, plan, and task rows. The CP-002 synthetic demo path below remains available under its own restrictions and expiry.

After tests pass on `dacn_test`, confirm the development `dacn` records are permitted for processing, the NestJS process uses `NODE_ENV=development` and database `dacn`, and its private `AI_RUNTIME_BASE_URL` and `AI_RUNTIME_TOKEN` are configured. In the **private NestJS environment only**, set `STUDENT_AI_PHASE1_ENABLED=true` and restart NestJS. The setting defaults to `false` in `.env.example`; it cannot enable production, another database, or non-Student AI tasks. To disable new inference and Phase 1 Apply immediately, set the value to `false` or remove it and restart NestJS. No database reset or reseed is needed. The mode fails closed from 2027-02-01 00:00 Asia/Ho_Chi_Minh unless a new approval extends it.

Use the three Student screens listed below with each Student's own data. Generation Preview allows the existing editable title/task fields and Apply persists the confirmed plan; refresh must read the saved plan. Adjustment displays an empty effective change set as “Kế hoạch hiện tại không cần điều chỉnh” without an Apply action. HTTP 504 remains `AI_TIMEOUT` with no automatic retry; cold-start 504 is a known development limitation. The 60-second timeout, model, prompts, runtime, and production capacity status are unchanged.

## Release gate before a live demo

The Project Owner approved the narrowly scoped CP-002 development demo waiver on 2026-12-10; see [the approval record](../releases/CP-002/Project_Owner_Approval_Record_CP-002_2026-12-10.md) and [governance addendum](../releases/CP-002/Document_Governance_and_Traceability_Index_CP-002_addendum.md). This is an explicit downstream exception to the frozen AI Contract §§15.4/17, CR-002/XAI-001, and CR-005's fail-closed dispatch rule for this demo only. Those documents remain unchanged. The manifest still says `capacityCertification: NONE`; the waiver does not create or imply a certified capacity profile.

The code checks only `NODE_ENV=development`, the exact flag `DEMO_STUDENT_AI_ENABLED=true`, runtime configuration, and the three Student task keys. **It does not verify that the endpoint is a T4, that the tunnel is private, or that the database contains only synthetic data.** The operator must verify each condition below before enabling the flag. Do not reuse the waiver in production or leave the flag enabled after the demo.

Keep the demo on a private development setup and synthetic data. Stop if any hardware, model, source, tunnel, or database check fails.

## What is packaged

- `ai/Dockerfile` copies the complete `ai/app` tree into the FastAPI image. This includes the task prompt registry, Release 1 schemas, and the MVP Learning Analysis schema under `ai/app/schemas/demo/`.
- `apps/api` owns the DTOs, final output validation, Student-to-runtime mapping, and persistence. `apps/api/scripts/copy-ai-schemas.mjs` copies the API schema pack into the NestJS build output.
- `apps/web` contains the Student screens and calls NestJS using `NEXT_PUBLIC_API_BASE_URL`. The browser does not call FastAPI or Ollama.
- The CPU/rollback model is pinned by `deployment/model-manifest.json`. The GPU overlay selects `deployment/model-manifest-t4.json`; keep both manifests intact.

Optional packaging check from the repository root (no inference):

```bash
docker build -f ai/Dockerfile -t dacn-ai-runtime-demo .
docker run --rm --entrypoint python dacn-ai-runtime-demo -c 'from pathlib import Path; root=Path("/app/app"); assert (root/"tasks/registry.py").is_file(); assert (root/"schemas/release1/student-learning-analysis.input.schema.json").is_file(); assert (root/"schemas/demo/student-learning-analysis.mvp.output.schema.json").is_file(); print("FastAPI prompts and schemas are in the image")'
```

## 1. Start the T4 runtime VM

Use the Linux T4 VM and NVIDIA Container Toolkit configuration. The 14B candidate has the direct runtime smoke evidence recorded below; authenticated browser flows still need verification. Keep the VM's `.env` private. Pulling the new model preserves the old Ollama model in the existing volume.

From the repository root on the VM:

```bash
AI_RUNTIME_GPU=1 bash ./ai/scripts/setup.sh
docker exec ai-ollama-1 ollama --version
docker exec ai-ollama-1 ollama ps
nvidia-smi
```

Check the model digest against `deployment/model-manifest-t4.json`, confirm `ollama ps` shows `100% GPU` during inference, and record VRAM with `nvidia-smi`. Stop if readiness fails, the digest differs, or layers fall back to CPU. A VM readiness check is:

```bash
curl --fail --silent http://127.0.0.1:8001/health/ready
```

The candidate uses 16,384 context tokens, up to 4,096 output tokens, temperature 0.2, top P 0.9, one parallel Ollama request, and Flash Attention. GPU setup preloads the model and keeps it resident (`OLLAMA_KEEP_ALIVE=-1`). The 60-second NestJS/FastAPI deadline remains fixed by the approved architecture. Input plus prompt/schema overhead plus output must fit within `num_ctx`; do not truncate input. If 16K causes OOM, first test `OLLAMA_KV_CACHE_TYPE=q8_0` on the Ollama service and recheck quality. Then try 12,288 and 8,192 `num_ctx` in the candidate manifest in that order, rebuilding the runtime each time. Record the exact tested manifest and results; do not claim a new capacity profile without the required tokenizer-bound review. If 4,096 output tokens exceeds the deadline, measure each Student task before reducing its limit; the current manifest has one shared limit.

Run each of the three Student UI flows below with Vietnamese and long representative input, repeated at least twice. Record schema validity, JSON truncation, latency, and peak VRAM; compare with a separate 1.5B run using the rollback procedure. The inference engine uses JSON Schema for Learning Analysis and JSON mode for the other tasks; NestJS remains the final output validator. Qwen2.5 is not a thinking model, so no thinking toggle is required.

### Measured T4 candidate result, 2026-12-13

On `dacn-test-ai-local` (Tesla T4 15,360 MiB, 7.3 GiB host RAM), the 14B tag/digest matched the candidate manifest. Ollama 0.40.15 reported context 16,384, Flash Attention enabled, 49/49 layers offloaded and `100% GPU`; peak sampled VRAM was 11,499 MiB. Both containers were healthy. After model load, six requests per Student task (one normal and one long Vietnamese fixture, each repeated three times) returned HTTP 200 and passed the runtime output schema. Latency ranges: Learning Analysis 6.53–13.25 s, Study Plan Generation 30.87–43.30 s, Adjustment 24.26–30.21 s. One captured output per task also passed the NestJS `AiOutputValidator` semantic check. JSON hashes differed between repeats, so wording was not byte-identical.

Two first Learning Analysis requests after cold load/restart returned HTTP 504 at 60.08 s and 60.06 s. The second occurred despite CLI preload: the first real prompt took about 46.5 s to process before output generation. This is an unresolved first-request failure, not an OOM; a following request succeeded in 7.01 s. A brief same-input 1.5B comparison on the same VM returned Learning Analysis in 8.65 s and Adjustment in 3.28 s, both schema-valid; its Study Plan Generation timed out at 60.04 s. The 14B runtime was restored afterward. These were direct FastAPI checks with repository synthetic fixtures. Full authenticated NestJS/UI Preview/Apply flows, long inputs near the 16K budget and production capacity have not been verified. The fixed 60-second limit comes from SRS v1.6; a 300-second change requires the separate change request in `docs/proposals/change-requests/`.

Rollback on T4: run `AI_RUNTIME_GPU=1 AI_RUNTIME_MODEL_MANIFEST=model-manifest.json bash ./ai/scripts/start.sh` to select the unchanged 1.5B manifest and model. To restore the candidate, run `AI_RUNTIME_GPU=1 bash ./ai/scripts/start.sh`. The rollback and restore health checks were verified on the VM. Do not delete either model blob. Disable the development demo flag before leaving the VM.

The FastAPI port is bound to VM loopback; Ollama is not published to the host.

## 2. Open the SSH/IAP tunnel from the Linux demo machine

Install and authenticate `gcloud` for the approved project. Substitute the actual VM, project, and zone values:

```bash
gcloud compute ssh "$GPU_VM" --project "$PROJECT_ID" --zone "$ZONE" --tunnel-through-iap -- -N -L 8001:127.0.0.1:8001
```

Keep this terminal open. In a second terminal, check `curl --fail --silent http://127.0.0.1:8001/health/ready`. Do not expose port 8001 publicly. Configure NestJS with `AI_RUNTIME_BASE_URL=http://127.0.0.1:8001` and the matching private runtime token in the local backend environment; never put the token in `NEXT_PUBLIC_*` or a browser setting.

## 3. Start the app with isolated synthetic data

Use a clean demo checkout or a dedicated worktree so the demo configuration cannot overwrite an existing `.env`. Create its `.env` from `.env.example`, set a new private `SEED_PASSWORD` (at least 12 characters), generate a local `JWT_ACCESS_SECRET`, and use a dedicated PostgreSQL port/database. Do not point the demo at an existing development or test database.

Before configuring the app, confirm that the demo database is a dedicated database with synthetic seed data only. Keep its database URL, JWT secret, and AI runtime token in the private local `.env`. After all operator checks above pass, set `AI_RUNTIME_BASE_URL=http://127.0.0.1:8001`, the private runtime token, `NODE_ENV=development`, and `DEMO_STUDENT_AI_ENABLED=true` in that isolated checkout. This flag activates only the approved CP-002 demo waiver; it does not certify capacity. Never set the flag in production or expose the runtime token through a `NEXT_PUBLIC_*` variable.

From that checkout:

```bash
pnpm install --frozen-lockfile
pnpm db:up
pnpm db:migrate
pnpm db:seed
pnpm dev
```

Wait for PostgreSQL, NestJS, and Next.js to become ready. Open `http://localhost:3100`. Sign in using the synthetic Student `student.one@example.test` and the `SEED_PASSWORD` value configured in the isolated checkout. The seed script requires an explicit password; do not reuse a personal or production credential. Disable `DEMO_STUDENT_AI_ENABLED` and stop the private tunnel when the demo ends.

## 4. UI checklist

Use the real UI and API with the VM runtime. Do not route these requests to Playwright fixtures or mock handlers.

### Learning Analysis — `/sinh-vien/phan-tich-ai`

- Sign in as the synthetic Student and open **Phân tích AI**.
- Request analysis.
- Confirm the page renders the backend-derived summary and suggestions; confirm data-dependent priority topics/classifications remain backend-owned.
- Confirm a failed or unavailable inference displays an error and does not show fabricated analysis.

### StudyPlan Generation — `/sinh-vien/ke-hoach-hoc-tap`

- Open or create the Student's study context using synthetic goal, weekly availability, and deadline values.
- Request an AI plan and inspect the preview. Confirm it is marked as not yet saved.
- Cancel once and confirm no plan is created.
- Request a fresh preview, confirm apply, and confirm the saved plan/tasks appear after refresh.

### StudyPlan Adjustment — `/sinh-vien/ke-hoach-hoc-tap/dieu-chinh`

- Open the current plan and request an AI adjustment.
- Inspect the proposed changes and confirm they are still only a preview.
- Cancel once and confirm the existing tasks remain unchanged.
- Request a fresh proposal, explicitly confirm it, and verify the updated tasks/progress after refresh.

## Demo limits and unchecked risks

- The provided T4 E2E results establish successful behavior for the recorded cases, not six-task conformance, capacity, concurrency, or production readiness.
- The manifest still has `capacityCertification: NONE`. CP-002 is approved only as a one-demo development waiver for the three Student tasks; it is not an approved capacity profile or production authorization.
- The browser E2E spec uses route mocks for AI responses. It is useful for UI behavior but cannot prove real Ollama inference. Keep previously captured real T4 evidence separate from mock E2E reports.
- T4 availability, VM access/IAP permissions, exact hardware allocation, cold-start latency, concurrent use, and the demo account's final seed state must be checked on the day of the demo.
- The synthetic seed is for a fresh isolated demo database. Do not reset or reseed any database containing user data.
