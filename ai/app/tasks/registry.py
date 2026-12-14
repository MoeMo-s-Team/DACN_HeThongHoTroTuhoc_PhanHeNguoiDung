TASKS = {
    "STUDENT_LEARNING_ANALYSIS": {
        "input_schema": "student-learning-analysis.input.schema.json",
        "output_schema": "student-learning-analysis.output.schema.json",
        "generation_schema": "student-learning-analysis.mvp.output.schema.json",
        "prompt_version": "stu-learning-analysis-v3",
        "instruction": (
            "Do not classify topics, select topic IDs, or generate strengths, weaknesses, or priority topics; "
            "the backend owns those results. "
            "Write every reasons entry in natural Vietnamese with Vietnamese diacritics. "
            "Never write Chinese or another language, even if input terms are English. "
            "Return one brief overall comment and 1 to 3 practical suggestions in the reasons array. "
            "Do not mention topic names, scores, mastery classifications, strengths, or weaknesses. "
            "Do not include numeric claims. "
            "The backend displays those authoritative results separately. "
            "Use only the supplied assessment context. Do not invent scores, classifications, progress, or facts. "
            "Set strengths, areasToImprove, and priorityTopics to empty arrays."
        ),
    },
    "STUDENT_STUDY_PLAN_GENERATION": {
        "input_schema": "student-study-plan-generation.input.schema.json",
        "output_schema": "student-study-plan-generation.output.schema.json",
        "prompt_version": "stu-study-plan-v1",
        "instruction": (
            "Propose a study plan using only supplied topics, goals, availability, and dates. "
            "Use only supplied topic IDs."
        ),
    },
    "STUDENT_STUDY_PLAN_ADJUSTMENT": {
        "schema_pack_version": "release2",
        "input_schema": "student-study-plan-adjustment.input.schema.json",
        "output_schema": "student-study-plan-adjustment.output.schema.json",
        "prompt_version": "stu-study-adjust-v2",
        "instruction": (
            "Use the supplied effective Topic mastery as context. "
            "Propose changes only to supplied TODO task IDs and mutable fields."
        ),
    },
    "TEACHER_CLASS_ANALYSIS": {
        "input_schema": "teacher-class-analysis.input.schema.json",
        "output_schema": "teacher-class-analysis.output.schema.json",
        "prompt_version": "tea-class-analysis-v1",
        "instruction": (
            "Summarize the supplied class indicators and recommend support using only supplied IDs "
            "and backend classifications."
        ),
    },
    "ADMIN_FEEDBACK_GROUPING_STAGE1": {
        "input_schema": "admin-feedback-grouping-stage1.input.schema.json",
        "output_schema": "admin-feedback-grouping-stage1.output.schema.json",
        "prompt_version": "adm-feedback-group-v1",
        "instruction": "Group supplied feedback into issue candidates and reference only supplied feedback IDs.",
    },
    "ADMIN_FEEDBACK_SUMMARY_STAGE2": {
        "input_schema": "admin-feedback-summary-stage2.input.schema.json",
        "output_schema": "admin-feedback-summary-stage2.output.schema.json",
        "prompt_version": "adm-feedback-summary-v1",
        "instruction": "Summarize the supplied validated issue groups and identify their priorities.",
    },
}
