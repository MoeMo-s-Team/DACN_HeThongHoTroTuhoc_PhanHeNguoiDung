# CP-002 Addendum Proposal — Student AI on the Primary Development Database

**Status:** APPROVED — downstream CP-002 development data-scope extension  
**Parent decision:** CP-002 Student AI Development Demo Waiver, approved 2026-12-10  
**Requested scope:** Development application using PostgreSQL database `dacn`  
**Capacity certification:** None; this proposal does not create or imply one.

## 1. Decision requested

Approve a time-limited extension of CP-002 so the existing development application may dispatch only these task keys to the privately tunneled Tesla T4 runtime while connected to `dacn`:

- `STUDENT_LEARNING_ANALYSIS`
- `STUDENT_STUDY_PLAN_GENERATION`
- `STUDENT_STUDY_PLAN_ADJUSTMENT`

The extension is limited to records and free-text inputs verified as synthetic. It does not authorize processing real student records, production use, other AI task keys, or any change to model, prompt, schema, manifest, or frozen baseline.

The Project Owner approved this exact proposal in the conversation on 2026-12-10. The decision is recorded at 2026-12-10 15:15:33 UTC (22:15:33 Asia/Ho_Chi_Minh) in [the CP-002 approval record](../../implementation/releases/CP-002/Project_Owner_Approval_Record_CP-002_2026-12-10.md). The approver is recorded as “Project Owner”; no personal/legal name was provided or inferred.

## 2. Affected requirements and current behavior

Affected references: `UC-STU-004`, `UC-STU-005`, `UC-STU-006`, `UC-STU-009`; `FR-STU-004`, `FR-STU-005`, `FR-STU-009`; `AI-REQ-015..023`; AI Contract v1.0 §§15.4/17; CR-002/XAI-001; CR-005 v1.0; API `API-STU-ANALYSIS-001`, `API-STU-PLAN-001`, `API-STU-ADJUST-001/002`; screens `SCR-STU-004`, `SCR-STU-005`, `SCR-STU-008`.

Current CP-002 permits dispatch only in an isolated development demo using an isolated synthetic database and `DEMO_STUDENT_AI_ENABLED=true`. It does not cover the primary `dacn` database. AI Contract §§15.4/17 and CR-005 remain fail-closed when no matching capacity profile exists. This addendum would be a narrow downstream waiver for the stated development scope only; the normative documents and manifest remain unchanged.

## 3. Proposed enablement boundary

Use a dedicated server-side opt-in setting `STUDENT_AI_DACN_DEV_ENABLED=true`. Dispatch must require all of the following:

1. `NODE_ENV` is exactly `development`.
2. The new opt-in setting is exactly `true`.
3. Runtime configuration is valid and authenticated.
4. The task key is one of the three Student keys listed above.
5. The authenticated caller is an active Student and existing ownership, eligibility, schema, semantic, and reference checks pass.
6. The specific data rows and user-entered text that the task will send are within the approved synthetic-data scope.

The setting must have no effect in production or for any other task. It must not be exposed to Next.js or the browser. Keep the AI runtime token in NestJS server environment only. The AI service must not connect to PostgreSQL.

The application enforces synthetic provenance using the exact seeded Student identity and row-ID namespaces, fixture-backed goal/availability/deadline inputs, and a separate generated-data ID namespace for plans/tasks created by a new approved synthetic Generation preview and Apply. A nonmatching request fails before dispatch using the existing `AI_RUNTIME_FAILURE` response and creates no attempt log. Do not infer synthetic provenance from an `@example.test` email alone.

The old `DEMO_STUDENT_AI_ENABLED` path remains isolated to the approved demo database `dacn_student_ai_demo_20261210`; it cannot enable `dacn` or arbitrary databases. The `dacn` waiver is enforced by the new opt-in flag, exact database name, development environment, and hard expiry below.

## 4. Data sent to the T4 runtime

NestJS sends only the validated task payload and the AI Contract envelope. Based on the current Student service mappings, the payload fields are:

| Task | Fields sent |
|---|---|
| Learning Analysis | optional goal; latest assessment topic ID/name, score, and backend classification |
| StudyPlan Generation | goal; available minutes per week; planning start and target deadline; latest assessment topic ID/name, score, and classification; MVP topic IDs/names |
| StudyPlan Adjustment | plan start/end; TODO task ID, title, estimated minutes, due date, priority; backend-derived actual/expected progress and overdue count; plan goal; sum of remaining TODO estimates |

Do not send account email, full name, password/hash, access token, runtime token, database credentials, unrelated history, or raw database records. Opaque task/topic IDs remain in the payload because output reference validation depends on them. User-supplied goals and task text are untrusted input and may be sent only when verified synthetic for this approved development use. `AIRequestLog` stores attempt metadata, not raw prompt/output by default.

## 5. Data verification and exclusions

Read-only inspection of `dacn` on 2026-12-10 found:

- 14 users; all 14 use `@example.test` addresses and have seed-shaped user IDs.
- 127 of 127 `AssessmentResult` rows have the deterministic seed ID prefix.
- 9 of 10 `StudyPlan` rows have the deterministic seed ID prefix. One non-seed plan belongs to the seeded `student.one@example.test` account.
- 28 of 34 `StudyTask` rows have the deterministic seed ID prefix. Six tasks belong to that non-seed Student One plan.
- There are 4 TemporaryContext rows owned by Student One. Their contents were not inspected because they are not needed to establish the outgoing AI payload scope.
- The seeded Student One account is ACTIVE/STUDENT and its account ID matches the seed fixture.

The seed source in `apps/api/prisma/seed.ts` establishes the synthetic origin of deterministic fixture IDs and fixture accounts. It does **not** prove the content of the one non-seed plan or its six tasks. Those seven rows are excluded from this approval scope until their text and origin are reviewed and recorded as synthetic. In particular, Adjustment must not send that plan or its tasks before verification. Existing Apply operations must not overwrite or delete these rows as a workaround.

The database contains assessment scores, study goals, progress and task text. This proposal authorizes these educational records only when synthetic and individually in scope as described above. It does not establish permission to process real student data. If any real or unverified record is selected, do not dispatch; obtain a separate authorization or use verified synthetic records.

### Implementation controls for the approved data scope

- Learning Analysis and Generation accept only seeded active Student identities, seed assessment/topic IDs, and exact fixture goals from `apps/api/prisma/seed.ts`; Learning Analysis may also use `goal: null`. Generation availability is limited to the fixture values (120, 180, 240, or 300 minutes per week), with the fixed synthetic deadline `2026-12-31T23:59:59.000Z`.
- Adjustment may use seed-fixture plan/task IDs and plans/tasks created by a new Generation preview that passed these checks and was explicitly applied. The existing non-seed Student One plan/task IDs are denied before dispatch. Progress metrics are calculated from the same eligible plan selected for the request.
- A newly eligible Generation preview is marked in its TemporaryContext. Its explicit Apply must preserve the validated preview text (no custom free-text overrides) and uses dedicated generated synthetic UUIDv4 namespaces `41000000-*` for plans and `61000000-*` for tasks. These do not overlap the seed namespaces. Existing/unmarked previews are never promoted. These existing UUID columns provide durable data lineage without a schema migration.
- Out-of-scope data or inputs fail before dispatch with the existing generic `502 AI_RUNTIME_FAILURE` and create no inference attempt log. A Generation Apply that would archive the excluded Student One plan is rejected before mutation with the existing context-conflict response. These are dev-waiver safeguards, not changes to the public API contract.

## 6. Runtime security and operational conditions

Before every authorized session, the operator verifies and records:

- approved VM identity and Tesla T4 hardware;
- exact approved source/image and model digest matching the existing manifest;
- readiness and model loaded on GPU;
- private IAP/SSH tunnel, with no public FastAPI or Ollama endpoint;
- authenticated NestJS-to-FastAPI token match, kept in private server environment;
- the connected database is exactly `dacn`, and the operator has excluded the seven unverified Student One plan/task rows from Adjustment use.

Do not print tokens, prompts, assessment values, or task text in logs. Do not add secrets to source, the repository `.env.example`, or frontend variables. Preserve existing authentication, Student authorization/ownership, validation, eligibility, safe error mapping, AI attempt logging, Preview/Apply state transitions, and database authorization.

## 7. Timeout, retries, validation and Apply

No changes are proposed to the existing contract behavior:

- 60-second external-attempt timeout;
- no automatic retry;
- NestJS schema, semantic, and reference validation before accepting AI output;
- never persist an unvalidated AI output;
- Learning Analysis is read-only;
- Generation and Adjustment remain Preview → explicit Student confirmation → Apply;
- no DB transaction is held open during inference;
- only a Student-confirmed Apply may mutate StudyPlan/StudyTask data.

Latency, timeout frequency, concurrency capacity, and output quality remain uncertified technical risks. The waiver must not be described as a capacity certification or production readiness.

## 8. Validity, monitoring and revocation

**Approved effective period:** from the approval timestamp through **2026-12-17 23:59 Asia/Ho_Chi_Minh**. It expires automatically then and does not renew by implication.

Revoke earlier by setting the new opt-in setting to `false` or removing it, restarting NestJS so the running process cannot retain the setting, and closing the private tunnel. The Project Owner may revoke at any time. Revocation stops new attempts; it does not undo Student-confirmed Apply changes or purge existing audit logs. Do not delete logs to simulate revocation.

## 9. Approval record

**Project Owner decision:** APPROVED for the scope in this addendum  
**Approver identity:** Project Owner (role stated directly in this conversation; personal/legal name not supplied or inferred)  
**Approval received:** 2026-12-10, direct approval message in this conversation  
**Decision recorded:** 2026-12-10 15:15:33 UTC / 22:15:33 Asia/Ho_Chi_Minh  
**Approved validity end:** 2026-12-17 23:59 Asia/Ho_Chi_Minh (exclusive cutoff at 2026-12-18 00:00)  
**Approved data scope / exclusions:** synthetic-only records; one existing non-seed Student One StudyPlan and its six non-seed StudyTasks remain excluded until separately verified  
**Approved private VM identity and operator:** must be verified by the operator before enabling; no identity is asserted by this approval record

This downstream waiver does not alter the AI Contract, CR-002/XAI-001, CR-005, the model manifest, or any frozen baseline artifact. It does not authorize production dispatch, capacity certification, other task keys, or processing real Student data.
