# CP-011 UI acceptance fixes and AI runtime alignment

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans task-by-task. Parent implements because implementer effort routing cannot match root requirements.

**Goal:** Resolve owner's quiz/PDF/publish feedback, move Student practice into the approved dedicated page, diagnose and align the existing local Teacher AI runtime.

**Architecture:** Preserve authenticated browser→NestJS REST and all business semantics. Reuse Student detail rendering on a new authenticated page; dashboard contains only list links. Use existing GPU Compose overlay and registered Teacher v3 manifest for local runtime configuration.

**Tech Stack:** Next.js/React/TypeScript, TanStack Query, NestJS, FastAPI/Ollama/Docker Compose.

**Spec:** CP-011 §11 and CP-007 §12, explicitly requested corrections and dedicated page chosen by owner on 2026-12-22. BR-030/045 and CP-011 endpoint/state/scoring constraints remain unchanged.

## Global constraints

- Frozen baseline read-only. No API/schema/scoring/role changes. Preserve existing unrelated edits and seed fix. Trace SCR-TEA-004/005/006, SCR-STU-001 and CP-011 receiving/authoring/publish flows.
- Existing owner instruction assigns UI acceptance to owner and skips renderer/browser test execution. Verify frontend with lint/typecheck/build; record manual cases. Run backend unit/contract checks for runtime alignment; no fake model-success claims or capacity certification.
- This is the persisted owner exception to frontend renderer/browser TDD execution from CP-011 §10 and original implementation plan Global Constraints. Do not reopen approval or claim those tests ran. Confirm RED from diagnosed handlers before edits and provide explicit before/after manual acceptance cases. Backend/runtime changes continue to use automated red/green checks. Do not create artificial pure helpers merely to mirror UI implementation in tests.
- Root skill says CodeGraph first when healthy; index contains only .gitignore. RTK not installed. Use direct file reads and commands.
- Human confirmation before publication remains. Failed publish/upload preserves draft and selected PDF for retry. Never print secrets/prompts/responses in diagnostics.

## Diagnosis

- PracticeQuizEditor.move and Lên/Xuống controls provide unwanted reordering; remove only these.
- PracticeForm resets File state but not native file input.value; synchronize resets when discarding a pending PDF or after successful upload, preserve on upload failure. Input may unmount for preview: ensure file picker and app file state cannot display contradictory filenames on return; consider replacing native filename presentation with a labelled custom chooser and state-derived filename while retaining accessible input.
- PracticeForm publish only updates record; parent keeps form mounted. Add onPublished callback after successful request, close parent form, refresh list, remove prefill studentId/topicId query parameters for the class list to avoid reopening on browser reload. Parent success notice persists outside form. On AI page close form and retain existing saved report reference behavior; do not reset valid analysis/report.
- StudentPracticePanel currently mounts full detail inside dashboard. Reuse detail in a dedicated route instead, keep list links in dashboard. Existing Student pages use AuthenticatedHome; preserve StudentNavigation and Editorial Tech layout.
- Docker runtime is live/ready, token matches backend. Last Teacher attempt failed AI_RUNTIME_PROTOCOL_FAILURE in 86ms. Backend expects teacher-evidence1 / tea-class-evidence-v3; container uses release1 / tea-class-analysis-candidate-v23 and 1.5B. Exact 7B model is already installed. Student/Admin development flags are false; report separately and do not enable other actors without scope/approval. No backend validation/gate weakening.

## Tasks

1. Teacher UI: remove reorder helper/buttons in `apps/web/app/giao-vien/practice-quiz-editor.tsx`; fix state-derived file selection UI in `practice-form.tsx`; add success-only onPublished(row) with parent notices/closing in class `practice-assignments.tsx` and `class-analysis.tsx`. Add optional `saveAiReport(ref): Promise<SaveTeacherReportResponseDto>` to form; the AI page passes its existing `save.mutateAsync`, so child report Save updates parent's saved report ID even if draft upload fails. Subsequent forms use `save.data.id`; only a new analysis resets that mutation as currently implemented. Preserve errors/retry. Class list removes only consumed prefill query fields and preserves unrelated search parameters. No full document reload needed: update query cache and navigation so success returns to list.
2. Student: extract existing detail into `apps/web/app/sinh-vien/de-xuat-luyen-tap/[recommendationId]/student-practice-detail.tsx`; add authenticated `page.tsx` with existing Student navigation/current Tổng quan and back link outside data-dependent rendering. Dashboard `student-practice.tsx` keeps paged list only and Link to detail. Reuse query keys, submission/history/completion/download logic. Back on detail has explicit fixed Tổng quan destination. No new menu, auto-complete, or frontend grading.
3. AI local runtime: protocol RED established by latest real backend request (AI_RUNTIME_PROTOCOL_FAILURE) and incompatible runtime manifest. WSL `nvidia-smi` now confirms RTX 4060 Laptop / 8188 MiB; current Ollama has DeviceRequests=null (CPU). Use existing Compose files, set process AI_RUNTIME_MODEL_MANIFEST=model-manifest.teacher-structured-evidence-v3-candidate.json and start base+GPU overlay with `up -d --build --wait`. Check actual GPU DeviceRequests, exact digest/readiness and registered schema/prompt. If GPU unavailable, stop the affected 7B GPU smoke and report rather than silently substitute a model or exceed limits. Recreate only services needed; preserve model volume and DB. Document reproducible Teacher start command in ai/README.md without changing default profile or manifest. One authenticated Teacher API analysis smoke with seed credentials kept only in process memory is GREEN only if backend accepts the actual output; respect 60s/no retry per attempt. Report content/timeout failures honestly; do not change prompts, model, guards, limits or certify profile in this task.
4. Teacher student detail: in `apps/web/app/giao-vien/lop-hoc/[classId]/sinh-vien/[studentId]/student-detail.tsx`, show existing score and classification beside Topic title while collapsed, remove duplicated expanded score/classification but retain evaluation date. In progress summary show `data.overdueTasks` entries with Course/Topic/title/due date and no-overdue/no-plan states. Use server classifications and overdue rows, not new calculations; preserve task drilldown. This is CP-007 §12 owner-authorized presentation amendment (SCR-TEA-004, UC/FR-TEA-002, BR-027, API-TEA-STUDENT-002).
5. Verify root lint/typecheck/build, contracts check, API unit suite and applicable runtime contract tests if runtime source/image alignment changes. Existing full DB integration result remains separate (two known Student AI transaction timeouts); UI fix does not mutate backend transaction code. No browser/renderer tests by owner's instruction. Independent read-only code review. Manual checklist: remove/reselect/same-file/success/failure/preview PDF; publish success/error/reload/prefill/AI source reuse; Student direct link, loading/error/back, submit/history/complete and auth ownership; Teacher Topic collapsed score/classification and overdue summary.

## Review focus

- A saved report ID must survive form close and creation of another proposal from the same AI result.
- Clearing an unsaved PDF must not delete an already saved attachment; replacing a PDF cannot claim success until upload succeeds.
- A failed publish leaves form visible; success closes it without clearing other class filters or reopening from stale prefill URL.
- Deep links remain protected and usable after reload; quizzes stay out of dashboard and grading remains server-owned.
- Runtime health alone does not imply correct task profile or a valid model response. Do not expose tokens in Compose diagnostics or output.

## Plan Review Gate

### Runtime packaging follow-up

Rebuilt image failed startup because the two Teacher schema files and their two API counterparts were checked out with CRLF. Dry-run SHA256 comparison proves converting only CRLF→LF restores all four files exactly to the existing published Teacher manifest digests; affected schema files have no Git content diff. Restore those canonical bytes without changing schema JSON or any SHA256SUMS. Add a narrow `.gitattributes` LF policy for those two Teacher schema paths to prevent recurrence. Preserve unrelated release2/SHA256SUMS edits. Existing runtime contract tests and checksum/parity tests verify the canonical assets; never weaken runtime validation. This extends packaging verification only and requires re-review before edits.

Approved by independent read-only `cp011_ui_plan_review` on 2026-12-22 after clarifying parent-owned report Save/reuse, confirmed GPU, persisted owner UI-test exception, and CP-007 amendment.

Runtime packaging re-review Approved on 2026-12-22. Full pytest then found two setup-script failures (`env: bash\r: No such file or directory`), with all 72 other tests passing. Extend the same LF checkout policy to `ai/scripts/*.sh`; restore only canonical Git bytes after verifying each current script differs solely by CRLF and has no unrelated content edits. This is an environment/packaging correction, with existing setup tests providing RED/GREEN. No shell logic changes.

Shell LF extension independently Approved on 2026-12-22 before edits.

## Execution evidence

- Teacher: reorder helper/buttons removed; PDF picker uses state-derived filename and immediately resets native input value for same-file reselect, cancellation and preview return. Successful upload clears pending file; failed upload retains it. Successful publish invokes parent close + notice/cache refresh; class list consumes only prefill query parameters and refreshes route. Failed publish does not close form.
- AI source report Save now runs through parent save mutation when form is opened from analysis; parent retains saved ID even if saving draft/PDF fails. Subsequent forms reuse that report until new analysis resets it.
- Student: dashboard contains paginated links only; dedicated authenticated route reuses detail/attempt/history/complete/download behavior and has navigation/back link independent of loading/error state.
- Teacher student detail: Topic header shows score/classification while collapsed. Expanded content retains evaluation date/task details. Progress section displays backend overdue rows with Course/Topic/task/date and explicit empty/no-plan states.
- AI diagnosis RED: old runtime used 1.5B release1 Teacher v23; backend used Teacher evidence v3. Last pre-fix real request failed AI_RUNTIME_PROTOCOL_FAILURE in 86ms. Rebuilt correct runtime initially failed startup because Teacher schemas had CRLF bytes. Read-only comparison proved all four runtime/API Teacher schemas normalize exactly to existing manifest hashes; restored canonical LF bytes, no JSON/SHA manifest or Git content changes. Narrow LF policy added. Release2/SHA256SUMS pre-existing diff left untouched.
- GPU confirmed RTX4060 Laptop8188MiB, actual Ollama DeviceRequests NVIDIA and 7B model running100% GPU. Correct runtime is healthy with existing v3 manifest. Cold real Teacher request returned AI_TIMEOUT at62227ms. A separate deliberate warm request through authenticated NestJS API returned HTTP200 in8593ms, accepted summary and3recommendations. No automatic retry/model/prompt/limit/validation changes. Cold-start timeout remains an operational limitation; this is smoke evidence, not capacity/quality certification. Student/Admin flags remain disabled; no claim about those actors' AI flows.
- Root lint/typecheck passed. API unit42 suites/449 tests passed. AI pytest initially72 passed/2 failed due setup.sh CRLF shebang; restored only one script proven CRLF-only against Git and added shell LF policy; full rerun74 passed (one upstream deprecation warning).
- Root `build` prepare step failed EPERM replacing Prisma DLL held by running backend. No Prisma/schema change required; `pnpm exec turbo run build` passed API+Web with fresh compilation including new Student route. Backend was not stopped.
- `pnpm contracts:check` passed. `git diff --check` passed. No diff in baseline, Teacher schema content or shell script content. Browser/renderer tests intentionally not executed per owner; DB integration not rerun because backend contracts/transactions unchanged (two previously recorded Student AI transaction timeout failures remain separate).
- Native `pnpm verify:baseline` cannot find sha256sum on Windows; fresh read-only LF-normalized comparison matched all12 manifest entries. Frozen files/manifest were never edited.
- Independent fresh read-only `cp011_ui_code_review`: Approved, no blocking findings. No commit/push/deployment requested. Diagnostic scripts removed after verification; no credentials or raw model output persisted.

## Owner manual checks

- [ ] Quiz editor has add/delete and no Lên/Xuống.
- [ ] Select PDF A, discard, select A again, cancel chooser, preview/return, save/upload success and retry failure: displayed pending filename always matches current selection; saved attachment remains separate.
- [ ] Publish from class list and from AI form: success closes form and keeps success notice; failure preserves inputs. Reload class list after Topic-prefilled creation does not reopen form.
- [ ] Save report through AI form, create another proposal from same result, and retry draft/PDF failure: no second report or inference required.
- [ ] Student dashboard stays short; link opens dedicated page. Reload/deep link works; back to Tổng quan available while loading/error. Own quiz results/history/self-confirm and PDF/Lesson links still work.
- [ ] Teacher Course→Topic shows score/classification on Topic row without expansion; tasks still expand, no-assessment state explicit. Progress shows overdue Course/Topic/title/date, plus no-overdue/no-plan states.
- [ ] Teacher AI analysis succeeds on current warm runtime; report separately if first request after model unload reaches60s. Use documented matching Compose profile when recreating AI services.
