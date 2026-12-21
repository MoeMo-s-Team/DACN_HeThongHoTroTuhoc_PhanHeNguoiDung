import json
from copy import deepcopy

import pytest
from jsonschema import Draft202012Validator
from test_runtime_contract import API_AI, FakeEngine, client, payload


@pytest.mark.parametrize("has_topics,has_students", [(True, True), (True, False), (False, True), (False, False)])
def test_teacher_generation_restricts_references_without_changing_contract(has_topics, has_students):
    request = payload("TEACHER_CLASS_ANALYSIS")
    request["input"]["topicAverageScores"] = (
        [
            {"topic": {"id": "topic-weak", "name": "Weak"}, "averageScore": 70, "weakTopic": True},
            {"topic": {"id": "topic-healthy", "name": "Healthy"}, "averageScore": 40, "weakTopic": False},
        ]
        if has_topics
        else []
    )
    request["input"]["needsAttentionStudents"] = (
        [
            {"studentId": "attention-only", "reasons": ["AVERAGE_SCORE_BELOW_60"]},
            {"studentId": "overlap", "reasons": ["COMPLETION_RATE_BELOW_50"]},
        ]
        if has_students
        else []
    )
    request["input"]["progressWarnings"] = (
        [
            {"studentId": "progress-only", "actualProgress": 10, "expectedProgress": 70},
            {"studentId": "overlap", "actualProgress": 20, "expectedProgress": 60},
        ]
        if has_students
        else []
    )
    original_request = deepcopy(request)
    schema_path = API_AI / "schemas/release1/teacher-class-analysis.output.schema.json"
    original_schema = schema_path.read_bytes()
    app, engine = client()
    response = app.post("/v1/infer", json=request, headers={"Authorization": "Bearer test-runtime-secret"})
    assert response.status_code == 200
    schema = engine.output_schemas[0]
    Draft202012Validator.check_schema(schema)
    validator = Draft202012Validator(schema)
    empty = {
        "summary": "Tóm tắt",
        "weakTopics": [],
        "progressIssues": [],
        "attentionGroups": [],
        "recommendations": [{"title": "Hỗ trợ", "description": "Theo dõi lớp"}],
    }
    assert validator.is_valid(empty)

    for topic_id, allowed in [("topic-weak", has_topics), ("topic-healthy", False), ("invented", False)]:
        candidate = {**empty, "weakTopics": [{"topicId": topic_id, "reason": "Củng cố"}]}
        assert validator.is_valid(candidate) is allowed

    for student_id in ["attention-only", "progress-only", "overlap", "invented"]:
        allowed = has_students and student_id != "invented"
        progress = {**empty, "progressIssues": [{"studentId": student_id, "description": "Theo dõi"}]}
        group = {
            **empty,
            "attentionGroups": [{"title": "Hỗ trợ", "studentIds": [student_id], "description": "Theo dõi"}],
        }
        assert validator.is_valid(progress) is allowed
        assert validator.is_valid(group) is allowed

    assert not validator.is_valid(
        {
            **empty,
            "attentionGroups": [
                {"title": "Hỗ trợ", "studentIds": [], "description": "Theo dõi"},
            ],
        }
    )
    assert not validator.is_valid({**empty, "unexpected": True})
    if has_students:
        expected = ["attention-only", "overlap", "progress-only"]
        assert schema["$defs"]["progressIssue"]["properties"]["studentId"]["enum"] == expected
        assert schema["$defs"]["attentionGroup"]["properties"]["studentIds"]["items"]["enum"] == expected
    assert request == original_request
    assert schema_path.read_bytes() == original_schema
    shape = engine.prompts[0].split("Required JSON shape:\n", 1)[1].splitlines()[0]
    assert json.loads(shape) == schema


def test_teacher_generation_constraints_do_not_leak_between_requests():
    app, engine = client()
    original = payload("TEACHER_CLASS_ANALYSIS")
    empty = deepcopy(original)
    for field in ("topicAverageScores", "needsAttentionStudents", "progressWarnings"):
        empty["input"][field] = []
    for request in (original, empty, original):
        assert (
            app.post("/v1/infer", json=request, headers={"Authorization": "Bearer test-runtime-secret"}).status_code
            == 200
        )
    assert engine.output_schemas[0] == engine.output_schemas[2]
    assert engine.output_schemas[0] != engine.output_schemas[1]


def test_teacher_prompt_keeps_reason_id_allowlists_and_allows_supported_multi_reason_groups():
    app, engine = client()
    response = app.post(
        "/v1/infer",
        json=payload("TEACHER_CLASS_ANALYSIS"),
        headers={"Authorization": "Bearer test-runtime-secret"},
    )

    assert response.status_code == 200
    prompt = engine.prompts[0]
    assert "Allowed attentionGroups studentIds by reason:" in prompt
    assert "Multiple reasons per group are valid when every listed ID supports each claim." in prompt
    assert "Each attentionGroups item represents exactly one reason code." not in prompt


def test_teacher_prompt_has_one_ordered_evidence_audit():
    app, engine = client()
    response = app.post(
        "/v1/infer",
        json=payload("TEACHER_CLASS_ANALYSIS"),
        headers={"Authorization": "Bearer test-runtime-secret"},
    )

    assert response.status_code == 200
    prompt = engine.prompts[0]
    audit_header = "Teacher evidence audit:"
    assert prompt.count(audit_header) == 1
    assert prompt.index(audit_header) > prompt.index("Allowed attentionGroups studentIds by reason:")
    assert "classAverageScore, classCompletionRate, and overdueTaskCount describe the class only." in prompt
    assert "Do not infer any student's score band or completion rate from class metrics." in prompt
    assert "An absent student reason is not evidence that the student scored above 60." in prompt
    assert "AVERAGE_SCORE_BELOW_60 means that student's average score is below 60." in prompt
    assert "COMPLETION_RATE_BELOW_50 means that student's plan completion is below 50%." in prompt
    assert "Progress claims use only that ID's progressWarnings percentages; they are not scores." in prompt
    assert "Check each attentionGroups title and description separately." in prompt
    assert "AND requires every claimed reason; a pure OR requires at least one named reason." in prompt
    assert "a low-average group may list A and a low-completion group may list B" in prompt
    assert "state the populations separately, not as the same students." in prompt
    assert "A group claiming both reasons may list only IDs that have both." in prompt
    assert "weakTopics[].reason must refer to that topic's own average." in prompt
    assert "Teacher summary/recommendation reason audit:" not in prompt
    assert "Teacher attention-group membership audit:" not in prompt


def test_teacher_invalid_generated_object_passes_through_unchanged_without_retry():
    generated = {
        "summary": "Invalid",
        "weakTopics": [{"topicId": "invented"}],
        "progressIssues": [{"studentId": "invented"}],
        "attentionGroups": [{"studentIds": ["invented"]}],
        "unexpected": True,
    }
    app, engine = client(FakeEngine(generated=json.dumps(generated)))
    request = payload("TEACHER_CLASS_ANALYSIS")
    for field in ("topicAverageScores", "needsAttentionStudents", "progressWarnings"):
        request["input"][field] = []
    response = app.post("/v1/infer", json=request, headers={"Authorization": "Bearer test-runtime-secret"})
    assert response.status_code == 200
    assert response.json()["output"] == generated
    assert engine.calls == 1
