# CP-002 Student AI Demo Waiver Release Plan

## Approved scope

Record the Project Owner's 2026-12-10 approval for a development-only live demo waiver covering exactly the three Student AI tasks on a private Tesla T4 VM with synthetic data. The waiver is an explicit, scoped exception to AI Contract v1.0 §§15.4/17, CR-002/XAI-001, and the approved CR-005 fail-closed rule; it does not amend those frozen/released sources or certify capacity. Keep the model manifest, model, prompts, schemas, production behavior, 60-second timeout, and no-retry behavior unchanged.

## Work

1. Release CP-002 as an approved downstream exception. Add an approval record and governance addendum that register the narrow override to CR-002/XAI-001 and CR-005, preserve frozen files, and state that no capacity profile is certified.
2. Update the demo runbook to state that code does not verify VM hardware or database contents: an operator must verify the exact T4 VM/model binding, private IAP tunnel, and isolated synthetic database before setting the development flag.
3. Restore the pre-branch Student Tasks plan-status wording so the existing empty-plan E2E remains valid; update its focused unit expectation if needed. Run Ruff formatting on the newly added runtime contract test that currently fails `ruff format --check`.
4. Verify the capacity gate unit test, Student label tests, isolated E2E without resetting existing databases, Ruff check/format, baseline checksum, and worktree diff. Do not run inference or deploy.
5. Hand off the live Browser Agent checklist: runtime/T4 readiness, IAP tunnel, isolated synthetic database, Student login, and three Preview/Apply flows.

## Stop conditions

- Do not edit `docs/baseline/`, `deployment/model-manifest.json`, prompts, schemas, or model configuration.
- Do not set the demo flag on this machine, dispatch inference, certify capacity, or deploy production.
- Stop the live demo if the exact T4 runtime/model binding, private tunnel, synthetic database, or approved scope cannot be confirmed.
- The Student Tasks E2E and Ruff formatting findings must be fixed and verified before claiming PR-ready.
