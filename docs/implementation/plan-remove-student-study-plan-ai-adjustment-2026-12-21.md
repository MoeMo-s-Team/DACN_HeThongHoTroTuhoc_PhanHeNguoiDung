# Implementation Plan — Remove Student AI Study Plan Adjustment

**Approved change:** [CR-DRAFT-Student-Study-Plan-AI-Adjustment-Removal-2026-12-21.md](../proposals/change-requests/CR-DRAFT-Student-Study-Plan-AI-Adjustment-Removal-2026-12-21.md)  
**Status:** Approved by fresh read-only Plan Review Gate on 2026-12-21.

## Outcome and boundaries

Remove the Student adjustment UI, API routes, service/DTO, and their application tests. Preserve the internal `STUDENT_STUDY_PLAN_ADJUSTMENT` task, schemas, task registry, contract tests and benchmarks under CR-005 v1.0, along with plan history, details expansion, all learning actions, AI plan generation/application, shared AI infrastructure, persisted records, and the historical Prisma enum/migration.

Do not edit `docs/baseline/` or historical benchmark run artifacts.

## Implementation sequence

1. **Update Student UI tests first.** Change `study-plan-handoff.test.tsx`, `student-progress.test.tsx`, and `apps/web/e2e/student-ai.spec.ts` to assert no adjustment action is present while keeping plan expansion/collapse, progress warning/metrics, and goal → mocked AI generation → apply → plan view. Update stale `/dieu-chinh` test paths in `student-navigation.test.tsx`. Then remove the adjustment page/component and its page-only test, and remove the CTAs from plan details and the Progress slow-warning.
2. **Remove dedicated API code.** Delete the adjustment controller, service, DTO, and service tests; remove module registration. Remove adjustment-only test cases and imports from `student-ai-phase1.integration-spec.ts` and `student-ai-apply-concurrency.integration-spec.ts` without changing plan generation/application concurrency coverage.
3. **Preserve the internal AI contract.** Do not change the task registry, capacity/task lists, output schema validation, runtime registry, schemas/checksums, request/success envelope allowlists, benchmark fixtures, contract tests, or historical benchmark outputs. Confirm the Student application has no caller after deleting its service.
4. **Regenerate API contracts** from the NestJS module and generated TypeScript types; confirm only the two adjustment routes and their DTOs disappear.
5. **Check stale references and run verification.** Search app code for adjustment route, Student service, DTO, page, and action references. Retain intentional internal AI-task references, frozen baseline, database enum/migration, and historical benchmark outputs.

## Verification

- `pnpm verify:baseline`
- `pnpm contracts:generate` and `pnpm contracts:check`
- `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm test:integration`, and `pnpm build`
- `uv run pytest` and `uv run ruff check .` from `ai/`
- Targeted Playwright checks for Student plan list expansion and the mocked goal → create plan → view plan flow.
- If database/runtime availability prevents a check, report it as not run and keep live AI unverified.
