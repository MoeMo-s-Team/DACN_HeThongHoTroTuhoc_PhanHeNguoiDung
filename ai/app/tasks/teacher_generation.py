from copy import deepcopy


def teacher_generation_schema(input_data: dict, output_schema: dict) -> dict:
    """Constrain generation only; the released contract and NestJS validation remain authoritative."""
    schema = deepcopy(output_schema)
    topic_ids = list(
        dict.fromkeys(item["topic"]["id"] for item in input_data["topicAverageScores"] if item["weakTopic"] is True)
    )
    student_ids = list(
        dict.fromkeys(
            item["studentId"] for field in ("needsAttentionStudents", "progressWarnings") for item in input_data[field]
        )
    )

    if topic_ids:
        schema["$defs"]["weakTopic"]["properties"]["topicId"]["enum"] = topic_ids
    else:
        schema["properties"]["weakTopics"]["maxItems"] = 0

    # Contract §11.3 allows the union for both student-reference fields.
    if student_ids:
        schema["$defs"]["progressIssue"]["properties"]["studentId"]["enum"] = student_ids
        schema["$defs"]["attentionGroup"]["properties"]["studentIds"]["items"]["enum"] = student_ids
    else:
        schema["properties"]["progressIssues"]["maxItems"] = 0
        schema["properties"]["attentionGroups"]["maxItems"] = 0

    return schema
