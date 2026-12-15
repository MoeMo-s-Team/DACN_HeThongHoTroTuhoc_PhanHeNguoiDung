/# Teacher offline content diagnostics and structured evidence proposal

## Scope

Replay synthetic evidence from v22 cases 03, 11, and 12 and v23 case 02 with the existing benchmark checker. Close two gaps: confusing a 0–100 score with a percentage, and treating a reason held by some student as evidence for a different student explicitly named in the narrative. Keep the existing diagnostics for unnamed populations and group membership. Deliver a draft change request for a future structured inference experiment.

Trace: UC-TEA-005/006, FR-TEA-004/005/006, BR-007/016/018/026/035, API-TEA-ANALYSIS-001, SCR-TEA-005, and AI Contract v1.0 §§5 and 11. Production behavior and the existing stop after v23 case 02 remain in force.

## Execution

1. In `apps/api/src/ai/teacher-ai-benchmark.spec.ts`, add red-first tests using the v23 case-02 score-percentage excerpts in their original fields and the existing case-02 evidence split. Include a narrative where the completion-only ID is explicitly described as below 60 even though a different ID supports low score. Include controls for 60 points, valid completion/progress percentages, a sentence with both a score and a separate percentage, a supported named student, conditional language, and existing unnamed/AND/OR behavior. Replay the exact v22 case 03/11/12 narrative excerpts. Keep regression excerpts in source so CI does not depend on gitignored captures. Run the focused Jest suite before editing the checker.
2. In `apps/api/scripts/benchmark-teacher-ai.ts`, add a diagnostic finding for clear score phrases that attach `%` to the score value. Keep the match within the metric phrase. Separately tighten the existing narrative reason diagnostic for an unambiguous clause with one exact known student ID and a factual claim. Check the named student's own evidence, including a progress-only ID with no attention reasons. Preserve the existing population and group rules and leave ambiguous attribution for manual review. No changes to production validation, prompts, generation, released schemas, runner gate thresholds, corpus, or historical artifacts.
3. Re-run the suites, then replay the four original captures offline with the updated checker and record findings. Use Jest and root `lint`, `typecheck`, `test`, `build`, and `verify:baseline` as applicable. If raw baseline checks fail on the Windows CRLF checkout, verify the LF-normalized bytes read-only and record both results. This delta does not require DB integration, browser E2E or inference.
4. Draft `docs/proposals/change-requests/CP-004-teacher-class-analysis-structured-evidence.md`. Describe a future design where the backend supplies typed facts, the model selects valid evidence references and drafts support actions in one attempt, and the backend validates references and renders factual statements from authoritative values. Explain the proposed changes to AI input/output ownership, semantic rejection and contract version. Include the existing behavior, traceability, compatibility and rollout decisions, and offline acceptance criteria before any focused GPU inference. Proposal review provides design feedback only. Changing the internal contract or running a candidate requires upstream approval and a separate reviewed implementation plan.

## Plan Review Gate

Approved by an independent read-only reviewer. Record offline findings with the four original capture IDs.

## Execution results

- Red-first tests reproduced missing score-unit and named-student findings. Follow-up regressions covered compound claims, separate subjects, and negation of a threshold. Teacher benchmark Jest passed all 74 tests in the final root run. Root `pnpm lint`, `pnpm typecheck`, `pnpm test` (371 API and 133 Web), and `pnpm build` passed.
- Offline replay detected the expected finding in all four original captures. The IDs and findings are recorded in [CP-004](../../proposals/change-requests/CP-004-teacher-class-analysis-structured-evidence.md#vấn-đề-và-bằng-chứng). The capture and benchmark inputs stayed in place. The raw v2 corpus SHA256 still matches `0dbfded504ab4a928fa3df756b557285a97ab9876e040c2342da6dd8c18b70b4`.
- Native `pnpm verify:baseline` could not start `sha256sum` on Windows. All 12 frozen file hashes matched after read-only LF normalization. No DB integration, browser E2E or inference ran because benchmark diagnostics and a draft proposal are the scope of this task.
- CP-004 is a draft awaiting upstream approval. The checker recognizes targeted text patterns. Manual review remains necessary for wording whose scope or subject is unclear.
