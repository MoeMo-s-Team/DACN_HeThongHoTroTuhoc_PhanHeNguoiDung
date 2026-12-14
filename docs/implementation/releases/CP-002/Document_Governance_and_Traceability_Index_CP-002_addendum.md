# Governance Addendum — CP-002 Student AI Demo Waiver

**Status:** Approved downstream exception  
**Approval record:** `Project_Owner_Approval_Record_CP-002_2026-12-10.md`  
**Proposal:** `docs/proposals/change-requests/CP-002-student-ai-development-demo-capacity-exception.md`

Read this addendum with the frozen R3 governance index, CR-002 v1.0, the CR-005 v1.0 release addendum, and the approved CP-002 decision record. It registers a one-demo, development-only dispatch exception for the three Student task keys on a private Tesla T4 VM with synthetic data. It does not revise or replace frozen documents.

| Authority | Effect |
|---|---|
| AI Contract v1.0 §§15.4/17; CR-002/XAI-001 | Remain fail-closed by default; waived only for the specific approved demo scope in CP-002. |
| CR-005 v1.0 | Runtime portability remains approved; capacity certification remains separate and is not granted by this waiver. |
| CP-002 | Allows only development + exact opt-in flag + the three Student task keys; operator verifies T4, private tunnel, source/model binding, and isolated synthetic data before enabling the flag. |
| `deployment/model-manifest.json` | Remains unchanged at `capacityCertification: NONE`. |

The Project Owner subsequently approved the **CP-002 DACN Development Data-Scope Extension** recorded in `CP-002-dacn-development-data-scope-addendum-approved.md` and the approval record. It extends dispatch to the primary development application connected to exactly `dacn`, but only for verified synthetic data, only with `STUDENT_AI_DACN_DEV_ENABLED=true`, and only until 2026-12-17 23:59 Asia/Ho_Chi_Minh. The original demo flag remains separate and cannot enable `dacn`.

The existing non-seed Student One StudyPlan and its six non-seed StudyTasks remain excluded. The extension does not amend frozen sources, grant capacity certification, or authorize production/real Student data. Existing 60-second timeout, no-retry, validation, authorization, ownership, persistence, and Preview/Apply behavior remain in force.
