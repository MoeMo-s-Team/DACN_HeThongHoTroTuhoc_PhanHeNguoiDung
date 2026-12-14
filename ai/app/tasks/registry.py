TASKS = {
    "STUDENT_LEARNING_ANALYSIS": {
        "input_schema": "student-learning-analysis.input.schema.json",
        "output_schema": "student-learning-analysis.output.schema.json",
        "generation_schema": "student-learning-analysis.mvp.output.schema.json",
        "prompt_version": "stu-learning-analysis-v1",
        "instruction": (
            "Do not classify topics, select topic IDs, or generate strengths, weaknesses, or priority topics; "
            "the backend owns those results. "
            "Return one brief overall comment and 1 to 3 practical suggestions in Vietnamese in the reasons array. "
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
        "input_schema": "student-study-plan-adjustment.input.schema.json",
        "output_schema": "student-study-plan-adjustment.output.schema.json",
        "prompt_version": "stu-study-adjust-v1",
        "instruction": "Propose changes only to supplied TODO task IDs and mutable fields.",
    },
    "TEACHER_CLASS_ANALYSIS": {
        "input_schema": "teacher-class-analysis.input.schema.json",
        "output_schema": "teacher-class-analysis.output.schema.json",
        "prompt_version": "tea-class-analysis-v1",
        # "instruction": (
        #     "Summarize the supplied class indicators and recommend support using only supplied IDs "
        #     "and backend classifications."
        # ),
        "instruction": (
            "Bạn hỗ trợ giáo viên phân tích dữ liệu lớp và đề xuất hỗ trợ. "
            "Viết mọi nội dung diễn giải bằng tiếng Việt. "
            "Mọi metric và cờ phân loại trong input là kết quả authoritative của backend. "
            "weakTopics chỉ được chứa topicId lấy từ topicAverageScores có weakTopic=true. "
            "Khi tất cả weakTopic đều false, trả weakTopics là mảng rỗng []. "
            "Dùng nguyên cờ weakTopic để xác định chủ đề yếu, kể cả khi một chủ đề "
            "có điểm thấp hơn điểm trung bình lớp hoặc thấp hơn chủ đề khác. "
            "progressIssues và attentionGroups chỉ dùng studentId thuộc hợp của "
            "needsAttentionStudents và progressWarnings. "
            "Mỗi attentionGroup có studentIds không rỗng và không trùng ID. "
            "Chỉ nhận xét dựa trên dữ liệu đã cung cấp, giữ nguyên metric và phân loại. "
            "Đề xuất hỗ trợ cụ thể, giữ quyền quyết định của giáo viên. "
            "Chỉ trả một JSON hoàn chỉnh đúng schema."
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
