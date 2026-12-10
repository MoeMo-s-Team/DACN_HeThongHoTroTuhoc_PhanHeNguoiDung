# Student AI MVP Demo Runbook (Linux + NVIDIA T4)

This is an operator guide for the existing Student AI screens. It does not certify capacity, change the model or prompt, or authorize production deployment.

## Release gate before a live demo

The Project Owner approved the narrowly scoped CP-002 development demo waiver on 2026-12-10; see [the approval record](../releases/CP-002/Project_Owner_Approval_Record_CP-002_2026-12-10.md) and [governance addendum](../releases/CP-002/Document_Governance_and_Traceability_Index_CP-002_addendum.md). This is an explicit downstream exception to the frozen AI Contract §§15.4/17, CR-002/XAI-001, and CR-005's fail-closed dispatch rule for this demo only. Those documents remain unchanged. The manifest still says `capacityCertification: NONE`; the waiver does not create or imply a certified capacity profile.

The code checks only `NODE_ENV=development`, the exact flag `DEMO_STUDENT_AI_ENABLED=true`, runtime configuration, and the three Student task keys. **It does not verify that the endpoint is a T4, that the tunnel is private, or that the database contains only synthetic data.** The operator must verify each condition below before enabling the flag. Do not reuse the waiver in production or leave the flag enabled after the demo.

Keep the demo on a private development setup and synthetic data. Stop if any hardware, model, source, tunnel, or database check fails.

## What is packaged

- `ai/Dockerfile` copies the complete `ai/app` tree into the FastAPI image. This includes the task prompt registry, Release 1 schemas, and the MVP Learning Analysis schema under `ai/app/schemas/demo/`.
- `apps/api` owns the DTOs, final output validation, Student-to-runtime mapping, and persistence. `apps/api/scripts/copy-ai-schemas.mjs` copies the API schema pack into the NestJS build output.
- `apps/web` contains the Student screens and calls NestJS using `NEXT_PUBLIC_API_BASE_URL`. The browser does not call FastAPI or Ollama.
- The Ollama model identity and runtime options remain pinned by `deployment/model-manifest.json`; do not edit it for a demo.

Optional packaging check from the repository root (no inference):

```bash
docker build -f ai/Dockerfile -t dacn-ai-runtime-demo .
docker run --rm --entrypoint python dacn-ai-runtime-demo -c 'from pathlib import Path; root=Path("/app/app"); assert (root/"tasks/registry.py").is_file(); assert (root/"schemas/release1/student-learning-analysis.input.schema.json").is_file(); assert (root/"schemas/demo/student-learning-analysis.mvp.output.schema.json").is_file(); print("FastAPI prompts and schemas are in the image")'
```

## 1. Start the T4 runtime VM

Use the approved Linux VM and NVIDIA Container Toolkit configuration. On the VM, use the same repository revision, manifest digest, prompt/schema source, and FastAPI runtime image that were used for the passing T4 checks. Keep the VM's `.env` private.

From the repository root on the VM:

```bash
docker compose -p ai -f ai/compose.yaml -f ai/compose.gpu.yaml up -d --wait ollama
docker exec ai-ollama-1 ollama pull qwen2.5:1.5b
docker exec ai-ollama-1 ollama --version
docker compose -p ai -f ai/compose.yaml -f ai/compose.gpu.yaml up -d --wait runtime
docker exec ai-ollama-1 ollama ps
nvidia-smi
```

Record the approved VM instance identity and operator access path. Check the model digest against `deployment/model-manifest.json`, confirm `ollama ps` shows the model loaded, and confirm GPU memory/use in `nvidia-smi`. Verify the VM runs the same approved checkout/image and manifest-bound model used for the T4 evidence. Stop if readiness fails, the digest differs, source/runtime binding cannot be confirmed, or inference is falling back to CPU. A VM readiness check is:

```bash
curl --fail --silent http://127.0.0.1:8001/health/ready
```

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
