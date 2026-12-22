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
        "prompt_version": "tea-class-analysis-candidate-v23",
        "instruction": (
            "Analyze the supplied class data and suggest practical support actions for the Teacher. "
            "Write narrative output in Vietnamese. Do not diagnose a student's ability, "
            "motivation, attitude, or awareness."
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
        "instruction": (
            "Dựa trên feedback, tagStatistics và issueGroups đã kiểm tra để viết tóm tắt (summary) "
            "và xác định các khu vực ưu tiên (priorityAreas). "
            "Khi phản hồi mô tả vấn đề hoặc nhu cầu cải thiện, đề xuất cách xử lý cụ thể trong recommendations, "
            "mỗi mục có title và description nêu hành động liên quan trực tiếp đến phản hồi. "
            "Nếu phản hồi chỉ có nhãn, nội dung giữ chỗ hoặc không đủ căn cứ, trả recommendations là []. "
            "Có thể dùng nội dung feedback khi issueGroups rỗng. "
            "Viết toàn bộ kết quả bằng tiếng Việt có dấu, kể cả khi nhóm đầu vào dùng ngôn ngữ khác. "
            "Giữ nguyên số liệu và tag do hệ thống cung cấp."
        ),
    },
}

TEACHER_STRUCTURED_EVIDENCE = {
    "input_schema": "teacher-class-analysis.input.schema.json",
    "output_schema": "teacher-class-analysis.output.schema.json",
    "task_contract_version": "structured-evidence-v1",
    "schema_pack": "teacher-evidence1",
    "prompt_version": "tea-class-evidence-v3",
    "instruction": (
        "Bạn hỗ trợ giáo viên lựa chọn trọng tâm hỗ trợ từ danh mục bằng chứng do hệ thống cung cấp. "
        "Chỉ trả các evidenceId có sẵn trong evidenceCatalog và các action/reason enum đúng schema. "
        "Không viết câu nhận định, metric, tên hoặc mã sinh viên/chủ đề trong candidate. "
        "Không đổi loại phạm vi lớp, chủ đề và sinh viên. Mọi thành viên trong một nhóm phải có đủ "
        "từng reasonCode đã chọn; nếu không, tách thành nhóm khác. Trả JSON đúng schema."
    ),
}

TEACHER_LEGACY_PROMPT_VERSION = TASKS["TEACHER_CLASS_ANALYSIS"]["prompt_version"]


def resolve_task_definition(task, settings, input_data):
    """Resolve a task's schema and prompt only from the selected manifest tuple."""
    if task not in TASKS:
        return None
    prompt_version = settings.prompt_versions.get(task)
    schema_pack = settings.task_schema_packs.get(task)

    if task == "TEACHER_CLASS_ANALYSIS":
        candidate_prompt = TEACHER_STRUCTURED_EVIDENCE["prompt_version"]
        candidate_pack = TEACHER_STRUCTURED_EVIDENCE["schema_pack"]
        if prompt_version == candidate_prompt and schema_pack == candidate_pack:
            if input_data.get("taskContractVersion") != TEACHER_STRUCTURED_EVIDENCE["task_contract_version"]:
                return None
            return TEACHER_STRUCTURED_EVIDENCE
        if prompt_version == TEACHER_LEGACY_PROMPT_VERSION and schema_pack == "release1":
            if "taskContractVersion" in input_data:
                return None
            return TASKS[task]
        return None

    definition = TASKS[task]
    if prompt_version != definition["prompt_version"] or schema_pack != definition.get(
        "schema_pack_version", "release1"
    ):
        return None
    return definition
