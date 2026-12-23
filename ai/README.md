# Local AI Runtime

**Status:** Task 7 implementation PASS. Installation on this workspace is not a clean-machine acceptance result. This package is not a certified capacity profile. NestJS Admin inference can be enabled for local development only with `AI_ADMIN_UNCERTIFIED_DEV_ENABLED=true`, `NODE_ENV=development`, and the `dacn` database; this bypasses only the missing-profile release gate and does not represent certification. Production remains fail-closed.

The runtime path is `Next.js → NestJS → FastAPI /v1/infer → Ollama`. CPU-local Ollama is the default. The optional Compose overlay uses NVIDIA GPU reservations. Ollama has no host-published port; FastAPI is bound to `127.0.0.1` only. The runtime has no PostgreSQL dependency or credentials.

## Pinned runtime

`deployment/model-manifest.json` is the source for model identity and generation options:

- Model: `qwen2.5:1.5b`, local digest `sha256:65ec06548149b04c096a120e4a6da9d4017ea809c91734ea5631e89f96ddc57b`.
- Quantization: `Q4_K_M`; license: Apache-2.0 for this model size. See the [official Ollama model library](https://ollama.com/library/qwen2.5).
- Ollama image: `ollama/ollama:0.40.15`; `num_ctx=32768`, `num_predict=-1`, `temperature=0`, `top_p=1`.
- Per-attempt runtime deadline: fixed at 60 seconds. No retries, model fallback, JSON repair, output coercion, or input truncation.
- Prompt versions are fixed in `app/tasks/registry.py` and match the NestJS registry. `promptVersion` is never accepted in the request.

Readiness stays false unless Ollama reports the configured model name and full digest. Setup also rejects a pulled model whose reported digest prefix differs from the manifest. Do not edit the manifest to make an alternate model pass; another model/hardware combination needs separate evidence and approval.

## T4 upgrade candidate

The GPU Compose overlay selects `deployment/model-manifest-t4.json`: `qwen2.5:14b-instruct-q4_K_M` (Q4_K_M, Apache-2.0), `num_ctx=16384`, `num_predict=4096`, `temperature=0.2`, `top_p=0.9`, and one Ollama request at a time. Flash Attention is enabled. GPU setup preloads the model and keeps it resident to avoid a cold request exceeding the fixed 60-second attempt deadline. The 1.5B default manifest and Ollama model volume remain available for rollback. This candidate has no certified capacity profile; do not present it as production ready.

On the GPU host, run `AI_RUNTIME_GPU=1 bash ./ai/scripts/setup.sh`, then `bash ./ai/scripts/smoke.sh`. Check `docker compose --env-file .env -f ai/compose.yaml -f ai/compose.gpu.yaml exec ollama ollama ps` for `100% GPU` and run `nvidia-smi` during inference. Follow [the T4 Student AI runbook](../docs/implementation/ai-runtime/Student_AI_MVP_Demo_Runbook.md) for live Student task checks and rollback. Do not infer VRAM, latency, or output quality from the manifest alone.

On the tested T4 VM (2026-12-13), 18/18 warm FastAPI requests across the three Student tasks passed the output schema; one captured output per task passed NestJS semantic validation. Peak observed VRAM was 11,499 MiB, with 49/49 layers on GPU. Two first requests after a cold load/restart timed out at 60 seconds, including one after CLI preload. Keep the 60-second baseline limit and treat the candidate as unsuitable for unattended first-request use until this is resolved; see the runbook and timeout proposal.

## Install and run

For Windows 11, use [the WSL2 + Docker Desktop setup guide](../docs/implementation/ai-runtime/AI_LOCAL_WINDOWS_SETUP.md) and its [installability checklist](../docs/implementation/ai-runtime/AI_LOCAL_WINDOWS_INSTALLABILITY_CHECKLIST.md). Run the Bash scripts below in Ubuntu/WSL2, not PowerShell.

Requirements: Linux x86_64, Docker Engine with Compose v2, Python 3.12, `uv`, and `curl`. CPU is the default. The first install downloads the pinned Ollama image and about 1 GB of model weights.

```bash
./ai/scripts/setup.sh
./ai/scripts/smoke.sh
./ai/scripts/stop.sh
```

The setup script creates a private local `.env` and fills an empty runtime token with a random local value, downloads the model, checks its digest prefix, builds the adapter and waits for model-specific readiness. Keep `.env` private. Re-run `./ai/scripts/start.sh` after setup to start both services.

For an NVIDIA GPU host with NVIDIA Container Toolkit configured for Docker:

```bash
AI_RUNTIME_GPU=1 ./ai/scripts/setup.sh
AI_RUNTIME_GPU=1 ./ai/scripts/start.sh
AI_RUNTIME_GPU=1 ./ai/scripts/stop.sh
```

GPU availability or successful installation does not certify AI Conformance/Capacity. The separate overlay does not create a capacity profile.

## Teacher development UI (structured evidence v3)

The current NestJS Teacher analysis sends `teacher-evidence1` / `tea-class-evidence-v3`. The default installation manifest uses the older Teacher contract, so its healthy/ready status alone does not make it compatible with the Teacher UI. An incompatible runtime can return `AI_RUNTIME_PROTOCOL_FAILURE` before inference.

For the existing local RTX 4060 development setup with the pinned 7B model already installed, start the matching registered candidate from the repository root in PowerShell:

```powershell
$env:AI_RUNTIME_MODEL_MANIFEST = 'model-manifest.teacher-structured-evidence-v3-candidate.json'
docker compose --env-file .env -f ai/compose.yaml -f ai/compose.gpu.yaml up -d --build --wait
```

This command requires an NVIDIA-capable Docker/WSL host and the exact model digest declared by that manifest. It preserves the model volume and PostgreSQL. Keep the private backend `.env` set to the matching `AI_RUNTIME_BASE_URL`/`AI_RUNTIME_TOKEN` and existing authorized `TEACHER_AI_DEV_ENABLED=true`, `NODE_ENV=development`, `dacn` development DB. Restart the backend only if its environment changed. Do not expose the runtime token in frontend configuration or terminal output.

Teacher schema JSON assets use LF line endings in both the runtime and API copies, pinned by `.gitattributes`. Keep their existing `SHA256SUMS` unchanged: a CRLF checkout can fail the byte-level checksum even when parsed JSON is equivalent.

Use the same overlay and manifest when recreating these AI services; starting only the base Compose file reselects the installation profile. The separate Student/Admin flags and all backend validation gates retain their existing meaning. This local candidate is not a certified capacity profile, and an accepted live smoke does not establish benchmark quality or universal success within 60 seconds.

## Contract tests

```bash
./ai/scripts/test-contract.sh
```

These fixture/mock-engine tests cover all six official task keys, Release 1 input schemas, auth, correlation, E5/E6, malformed/empty inbound HTTP JSON, timeout, readiness, digest mismatch and schema byte equality with NestJS. They do not call Ollama and are not model-quality or latency evidence.

The standalone runtime endpoints are `GET /health/live`, `GET /health/ready`, and `POST /v1/infer`. The inference endpoint requires `Authorization: Bearer $AI_RUNTIME_TOKEN`. It accepts only the v1.0 envelope. Malformed inbound HTTP JSON maps to `INVALID_REQUEST`; generated empty, malformed or non-object text maps to `INFERENCE_FAILED`; a parsed JSON object is returned unchanged for NestJS validation. The adapter does not validate output task schema or business references.

For a separate real-runtime smoke, start the stack and send one small official fixture to `/v1/infer` using its auth token. Record the model digest, host, Ollama version, task and elapsed time. Label this as smoke only. Do not use it as a capacity benchmark or disable NestJS's fail-closed preflight.

## Troubleshooting

- **Setup rejects the model digest:** stop; inspect `ollama list` and the full digest from Ollama `/api/tags`. Do not pull another tag or change the manifest to bypass the pin.
- **`/health/ready` returns 503:** check `docker compose --env-file .env -f ai/compose.yaml ps` and `docker compose --env-file .env -f ai/compose.yaml logs --tail=50 ollama runtime`. Logs contain no request bodies, prompt text, generated output or token.
- **Runtime returns 401:** confirm the same private `AI_RUNTIME_TOKEN` is configured for NestJS and the adapter. Never paste the token into a ticket or shell transcript.
- **Runtime returns 503:** verify Ollama is healthy and the exact model digest is present. No model fallback is attempted.
- **Runtime returns 504 / `INFERENCE_FAILED`:** the one generation exceeded the runtime's 60-second deadline. There is no automatic retry.
- **Port 8001 is occupied:** set `AI_RUNTIME_PORT` in `.env` and use that URL for `AI_RUNTIME_BASE_URL`.

Installability and AI Conformance/Capacity remain separate gates under CR-005. CPU exploratory runs and T4 smoke evidence are not certification. The explicit Admin development override allows a real local demo while leaving production dispatch blocked until a matching profile is approved.
