# TP-AI-ADMIN-DEVELOPMENT-OVERRIDE

## Scope

Allow real Admin feedback inference for a local demo without representing the installed model/runtime settings as a certified capacity profile. This is a development-only dispatch exception; the production contract remains fail-closed.

## Current behavior

`AI_Contract_v1.0_baseline_final.md` §15.4 requires a released capacity profile bound to contract version, model, tokenizer, active prompt versions, and measured token budgets. NestJS rejects missing or mismatched profiles before network dispatch. The current local runtime has no such profile, so both Admin feedback tasks return `502 AI_RUNTIME_FAILURE` before `AIRequestLog` creation.

## Proposed behavior

Permit `ADMIN_FEEDBACK_GROUPING_STAGE1` and `ADMIN_FEEDBACK_SUMMARY_STAGE2` only when `NODE_ENV=development`, `AI_ADMIN_UNCERTIFIED_DEV_ENABLED=true`, `DATABASE_URL` resolves to database `dacn`, and the runtime is configured. Keep task schemas, prompt versions, backend authorization, output validation, request logging, and persistence unchanged. Do not create or label a capacity profile as certified. Production and any other database continue to fail closed.

## Impact

Affected API: existing `POST /api/v1/admin/feedback/analysis`; AI Contract tasks above. No endpoint, request/response, permission, business-rule, or UI behavior changes. Implementation setting: `AI_ADMIN_UNCERTIFIED_DEV_ENABLED`.

## Implementation status

Implemented as a local development opt-in pending review/approval under proposal mode. This proposal does not modify the frozen baseline.
