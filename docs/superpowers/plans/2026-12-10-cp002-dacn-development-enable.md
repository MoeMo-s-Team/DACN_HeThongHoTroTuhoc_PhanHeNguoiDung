# Plan — Enable Student AI on the verified synthetic `dacn` scope

## Outcome and boundaries

Implement the Project Owner-approved CP-002 extension for the primary development app and `dacn`, without changing production behavior, the frozen baseline, AI Contract, model/prompt/manifest, or existing database rows. Keep the pre-existing non-seed Student One plan and its six tasks excluded. Do not change any data except an explicitly confirmed Student Preview/Apply operation. The approval was recorded in this conversation at 2026-12-10 15:05:22 UTC (22:05:22 Asia/Ho_Chi_Minh); approver is recorded as Project Owner, with no personal name provided.

## Traced scope

- `UC-STU-004`, `FR-STU-004`, `API-STU-ANALYSIS-001`, `SCR-STU-004` — Learning Analysis.
- `UC-STU-005/006`, `FR-STU-005`, `API-STU-PLAN-001`, `SCR-STU-005` — Generation Preview/Apply.
- `UC-STU-009`, `FR-STU-009`, `API-STU-ADJUST-001/002`, `SCR-STU-008` — Adjustment Preview/Apply.
- AI Contract §§15.4/17, CR-002/XAI-001, and approved CR-005's fail-closed rule — remain normative; the direct Project Owner approval creates only a narrow downstream CP-002 waiver for this development and synthetic-only scope. Record it in the CP-002 approval record and governance registration; do not edit any frozen source.

## Work sequence

1. Record the decision with the actual record time and role identity supplied; mark the draft addendum approved, publish the approved release copy, update CP-002 governance registration and release checksums. State that the approval waives CR-002/XAI-001 and CR-005's profile gate only inside this exact scope. Do not edit `docs/baseline/` or the model manifest.
2. Add failing unit tests before any production code/config changes. Cover all allow/deny combinations, deadline expiry, demo-flag isolation from `dacn`, synthetic input allow/deny, excluded plan/task data, context marker and lineage IDs, and Apply text overrides. Add DB integration coverage for Apply lineage and Adjustment selection; use isolated `dacn_test` only. No existing `dacn` Apply is automated.
3. Add `STUDENT_AI_DACN_DEV_ENABLED` to NestJS-only configuration. Require `NODE_ENV=development`, exact flag value `true`, unexpired hard-coded waiver deadline (`2026-12-18T00:00:00+07:00`, exclusive), valid runtime auth/config, exact DB name `dacn`, and one of the three approved Student task keys. A `dacn` connection must never pass using `DEMO_STUDENT_AI_ENABLED` alone. Preserve the old demo flag only when the DB name is exactly `dacn_student_ai_demo_20261210`; it must not enable other DBs. Production stays fail-closed.
4. Enforce exact fixture-backed input criteria: seeded active Student IDs/emails; all selected MVP assessment rows have seed IDs; topic IDs are seed IDs; goal is one of the exact goal strings in `seed.ts`; generation availability matches seed values and target deadline equals the synthetic fixture date `2026-12-31T23:59:59.000Z`; no arbitrary free text reaches runtime. Nonmatching development input fails before dispatch with existing `502 AI_RUNTIME_FAILURE` and creates no attempt log.
5. For Adjustment, select/validate only seed-fixture plans/tasks or approved synthetic-generation lineage IDs and calculate metrics from that same selected plan. Reject the current non-seed Student One plan and its six non-seed tasks. Never let that plan be archived as part of Generation Apply; reject that Apply before mutation using existing context-conflict semantics.
6. Mark a Generation TemporaryContext synthetic only when its input passed the DACN scope checks. Existing/unmarked contexts are never promoted. On a new approved Apply, require title/goal text to equal the validated preview (no user free-text overrides), then atomically assign collision-resistant random UUIDv4 values with distinct reserved first-group namespaces `41000000-*` (plans) and `61000000-*` (tasks). Replacing only the random first UUID group preserves the UUIDv4 version/variant and leaves 90 random bits; these prefixes do not overlap seed namespaces (`40000000-*` plans, `60000000-*` tasks). Adjustment accepts those generated namespaces only for rows created by this trusted Apply path. This durable provenance uses existing UUID columns; no DB schema migration or TemporaryContext retention dependency.
7. Run baseline verification, unit tests, integration tests, lint, typecheck, build. Do not enable the development flag or call the runtime until code gates pass.
8. Verify the approved T4 VM identity/operator, private IAP tunnel, FastAPI readiness, model digest/source binding, GPU-loaded model, and NestJS/FastAPI token match without printing secrets. If any are unavailable or cannot be verified, leave the flag false and report BLOCKED.
9. If all runtime evidence passes, set the development-only flag in the private root development environment, restart NestJS, and make one real inference per flow where needed. Use synthetic fixture values only, avoid duplicate requests, do not auto-apply. Stop before any Apply mutation until the Student explicitly confirms it.

## Acceptance checks

- All default, production, wrong-database, disabled-flag, non-Student-task, non-seed-data, and unverified-plan cases fail before network dispatch and create no AI request log.
- The waiver stops at its approved expiration even if the environment flag remains true; the demo flag alone cannot enable `dacn`.
- The old CP-002 demo path requires its exact isolated database name and cannot enable arbitrary databases.
- Approved development + `dacn` + exact flag + valid runtime + synthetic data dispatches only the three Student task keys.
- Only new, marked synthetic previews can produce generated-lineage IDs; old contexts and the seven existing unverified rows remain excluded.
- Authentication, user/ownership checks, 60-second timeout, no automatic retry, output validation, AI request logging, TemporaryContext replay/consume semantics, and Preview/Apply confirmation remain intact.
- Existing unverified plan/task records and the rest of `dacn` remain unchanged unless the Student confirms Apply.
- `pnpm verify:baseline`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm test:integration`, and `pnpm build` pass; real inference evidence is recorded separately from mocks.

## Stop conditions

- Missing Project Owner personal name is recorded transparently; never infer a name from Git config or machine identity.
- Missing VM/operator identity, T4 evidence, tunnel, source/digest binding, token match, or readiness blocks flag activation and real inference.
- Existing Student Tasks E2E and Ruff format reports are not silently treated as passing; report their current disposition, and do not claim PR-ready if either applicable check fails.
- Any synthetic-data check that cannot establish provenance blocks that task without falling back to the unverified Student One plan/task rows.
- Any unexpected mutation, authentication failure, validator failure, timeout, or capacity/performance issue stops further real requests; do not retry automatically.
