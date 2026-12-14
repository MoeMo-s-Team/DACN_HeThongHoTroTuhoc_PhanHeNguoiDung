# CR-008 Downstream Authority Addendum v1.0

**Date:** 2026-12-13  
**Status:** APPROVED — DOWNSTREAM RELEASE  
**Authority:** CR-008 v1.0 approved by User / Project Owner  
**R3 freeze:** `DACN-REQ-UC-BL-2026-10-26-R3` is unchanged and immutable.

## 1. Effective Student mastery

Read CR-008 §§2–3 as downstream amendments to the listed R3 requirements and use cases. Effective Student Topic mastery is computed from the latest AssessmentResult and latest QuizAttempt per Lesson using the approved 30/70 rule, existing classification thresholds, and null when there is no data. AssessmentResult and QuizAttempt histories remain append-only. Existing records participate without migration because the calculation reads source histories directly.

Student Dashboard, Topic Results, Student Learning Analysis, Study Plan Generation, Study Plan Adjustment, quiz submit and attempt detail share the same backend computation. Plan Adjustment's strict internal input schema/payload receives effective mastery for Topics in TODO tasks through a versioned Schema Pack Release 2 overlay. Its optional protocol field is always populated by NestJS, and its prompt version is `stu-study-adjust-v2`. Keep Schema Pack Release 1 byte-for-byte unchanged; Adjustment route, task key, model, output schema, allowed task mutations and Preview → Apply flow remain unchanged. Capacity/conformance for the expanded input must be reassessed before any runtime readiness claim. Teacher reads and metrics retain their current approved AssessmentResult semantics.

Each mastery read obtains assessment and attempt rows under one PostgreSQL Repeatable Read snapshot. Latest ties use `evaluatedAt/submittedAt DESC, id DESC`. Quiz submissions append attempts; subsequent score reads include committed attempts. New AssessmentResults are visible on subsequent reads without a projection writer. The current API has no AssessmentResult creation service. Existing history requires no backfill because it is queried directly.

## 2. Shared learning resource / task association

Lesson belongs to Topic and Course, independent of StudyPlan/Student. A StudyTask can reference a published Lesson only when it belongs to the same Topic and the backend relevance matcher accepts the task title/goal and Lesson title/description. AI cannot provide Lesson IDs. No match leaves `lessonId = null`. Task Lesson links use the shared Lesson Detail page; quiz does not complete the task. Plan deletion does not delete learning content or history.

## 3. Seed/data authority

Use the existing Course and 9 Topics found in the development DB snapshot. Seed changes preserve stable IDs and meanings for existing Lesson/Quiz/Question history, are idempotent, and do not delete Student records/attempts. Prioritize one quality lesson for every Topic, target 18 total, stretch 27. These are time/content goals rather than acceptance by count alone.

## 4. Schema/API/UI boundary

The approved implementation strategy dynamically derives mastery; no projection schema/backfill is planned. Existing Student API routes and ownership checks stay. DTOs may be extended only for computed current mastery and coverage; the quiz result endpoint returns current mastery after submit/reload, not a fabricated historical before/after snapshot. Adjustment's internal AI input uses a versioned Release 2 schema overlay; do not edit Release 1. Any fallback requiring a mastery projection or broader public API behavior requires an amended plan and renewed approval. No R3 source file, manifest, Teacher flow, AI endpoint, or AI model is changed by this addendum.
