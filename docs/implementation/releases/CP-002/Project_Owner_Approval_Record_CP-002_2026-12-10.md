# Project Owner Approval Record — CP-002 Student AI Demo Waiver

**Decision date:** 2026-12-10 (Asia/Ho_Chi_Minh)  
**Approver:** Project Owner  
**Decision:** Approved for the scoped development demo below  
**Capacity certification:** None

## Approved scope

- Permit real inference for `STUDENT_LEARNING_ANALYSIS`, `STUDENT_STUDY_PLAN_GENERATION`, and `STUDENT_STUDY_PLAN_ADJUSTMENT` only.
- Permit dispatch only in the isolated demo application with `NODE_ENV=development` and `DEMO_STUDENT_AI_ENABLED=true`.
- Use the privately tunneled Tesla T4 VM and synthetic Student data only. Before enabling the flag, the operator must verify the VM identity, approved T4 runtime, exact model digest and source binding, private IAP tunnel, and isolated synthetic database. The application flag does not verify the GPU or database contents.
- Keep existing ownership, eligibility, schema/semantic/reference validation, human confirmation, logging, 60-second timeout, and no-retry behavior.
- Disable the flag after the authorized demo. This approval does not authorize production dispatch, other task keys, or continuing use outside the demo.

## Authority resolution

This is an explicit, narrow downstream waiver of the capacity-profile dispatch gate in frozen AI Contract v1.0 §§15.4/17 and CR-002/XAI-001, and the corresponding fail-closed rule released under CR-005. Those source documents remain unchanged and normative outside this narrowly approved demo exception. The waiver does not waive the evidence needed for a capacity certification, alter the model manifest, create a capacity profile, or claim production conformance.

The approval was received directly from the Project Owner in the task conversation on 2026-12-10. CP-002's implementation hold is lifted only within this scope. The operator runbook and governance addendum are part of this approval record.

## Approved extension — primary development database `dacn`

- **Decision:** APPROVED — extend CP-002 to the primary development application using database `dacn`, limited to verified synthetic data and the three Student task keys in the approved addendum.
- **Approver:** Project Owner. The approver directly identified this role in the approval conversation. No personal/legal name was provided; none is inferred from a machine account or Git configuration.
- **Approval source:** direct user approval in this conversation, explicitly approving `CP-002-dacn-development-data-scope-addendum.md` within its stated scope.
- **Decision recorded:** 2026-12-10 15:15:33 UTC (22:15:33 Asia/Ho_Chi_Minh).
- **Effective period:** through 2026-12-17 23:59 Asia/Ho_Chi_Minh; dispatch expires at 2026-12-18 00:00 Asia/Ho_Chi_Minh, even if the development flag remains set.
- **Data exclusions:** the existing non-seed Student One StudyPlan and its six non-seed StudyTasks remain excluded. They must not be sent to AI or overwritten as a way to pass the gate.
- **Implementation boundary:** only `NODE_ENV=development`, exact `STUDENT_AI_DACN_DEV_ENABLED=true`, exact DB `dacn`, valid authenticated runtime configuration, unexpired approval, and the three approved Student task keys. The old demo flag does not enable `dacn`.
- **No certification:** `capacityCertification` remains `NONE`; this approval does not create a capacity profile, change the model manifest, or authorize production.
- **Safeguards retained:** authentication, Student authorization/ownership, eligibility, schema/semantic/reference validation, AI attempt logging, 60-second timeout, no automatic retry, and explicit Student Preview/Apply confirmation.

The role-level identity is verified only from the direct approval message in this conversation. If governance later requires a personal/legal name or another institutional identity proof, add it through a subsequent approval-record amendment; do not infer it from the active VM operator account.
