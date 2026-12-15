# Next.js dev/build output isolation — 2026-12-15

## Incident and cause

The owner reported `Cannot find module './319.js'` from `apps/web/.next/server/webpack-runtime.js` after CP-009 verification builds. An HTTP request to `http://127.0.0.1:3100/` reproduced **500** with that missing-chunk message. The active Next.js development server and production builds used the same default `.next` output directory.

Inspection showed a development webpack runtime resolving chunks as `./<id>.js`, while production chunk `319.js` was present at `.next/server/chunks/319.js`. Running verification builds against the active dev output mixed incompatible runtime artifacts. This was caused by the verification procedure, not a missing source module or a new Teacher API error.

## Fix

- `apps/web/next.config.ts` now chooses `.next-dev` only for `PHASE_DEVELOPMENT_SERVER`; production build and production server keep `.next`.
- `.gitignore` ignores `.next-dev/` alongside the existing generated output patterns, preserving previous user edits.
- `apps/web/tsconfig.json` includes generated `.next-dev/types/**/*.ts` alongside production types.
- `apps/web/app/next-config.test.tsx` adds two non-rendering regression tests: dev/build directories differ; build/start production directories match. The first test was observed failing on the original configuration, then both passed after the fix.

The running development process automatically reloaded the changed configuration and created fresh `.next-dev` artifacts. No source/cache deletion, manual process termination, database operation, dependency update or baseline change was needed. This is a tooling repair preserving existing API, routes, permissions and all Screen/UC/FR/BR behavior, including CP-009.

## Verification observed

| Check | Result |
| --- | --- |
| Original root HTTP request | Reproduced **500**, missing `./319.js`. |
| Configuration tests plus CP-009 pure helper tests | **PASS — 3 files, 19 tests**; no UI rendering/browser automation. |
| `pnpm --filter @dacn/web lint` | **PASS**. |
| `pnpm --filter @dacn/web typecheck` | **PASS** with dev and production generated types present. |
| `pnpm --filter @dacn/web build` while the dev server remained running | **PASS**, all 21 pages generated; production writes `.next`, dev writes `.next-dev`. |
| HTTP smoke checks with the repaired dev server, repeated following build | **200** on `/`, `/dang-nhap`, `/giao-vien/lop-hoc`; no missing-module message. |
| `git check-ignore apps/web/.next-dev/server/webpack-runtime.js` | **PASS**, generated dev output is ignored. |
| `git diff --name-only -- docs/baseline` | Empty; frozen baseline untouched. |

These checks establish server recovery and output isolation. The owner retains manual UI/business-flow acceptance. The unrelated backend test failures recorded in the CP-009 handoff were not changed by this repair.
