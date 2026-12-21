import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from jsonschema import Draft202012Validator
from test_runtime_contract import (
    ROOT,
    FakeEngine,
    client,
    payload,
)

import app.main as runtime_main

TASK = "TEACHER_CLASS_ANALYSIS"
TASK_CONTRACT_VERSION = "structured-evidence-v1"
PROMPT_VERSION = "tea-class-evidence-v3"
SCHEMA_PACK = "teacher-evidence1"


def structured_input() -> dict:
    return {
        "taskContractVersion": TASK_CONTRACT_VERSION,
        "evidenceCatalog": [
            {"evidenceId": "F1", "scope": "class", "kind": "CLASS_AVERAGE_SCORE", "value": 58.5},
            {"evidenceId": "F2", "scope": "class", "kind": "CLASS_COMPLETION", "value": 55},
            {"evidenceId": "F3", "scope": "class", "kind": "OVERDUE_TASK_COUNT", "value": 3},
            {
                "evidenceId": "F4",
                "scope": "topic",
                "kind": "WEAK_TOPIC",
                "topicId": "topic-1",
                "value": {"topicName": "Đại số", "averageScore": 54.2},
            },
            {
                "evidenceId": "F5",
                "scope": "student",
                "kind": "ATTENTION_REASON",
                "studentId": "opaque-student-a",
                "value": "AVERAGE_SCORE_BELOW_60",
            },
            {
                "evidenceId": "F6",
                "scope": "student",
                "kind": "PROGRESS_WARNING",
                "studentId": "opaque-student-b",
                "value": {"actualProgress": 40, "expectedProgress": 70},
            },
            {
                "evidenceId": "F7",
                "scope": "class",
                "kind": "CLASS_CONTEXT",
                "value": {"studentCount": 24},
            },
        ],
    }


def structured_candidate() -> dict:
    return {
        "taskContractVersion": TASK_CONTRACT_VERSION,
        "highlights": ["F1", "F4", "F5"],
        "attentionGroups": [{"reasonCodes": ["AVERAGE_SCORE_BELOW_60"], "evidenceIds": ["F5"]}],
        "recommendations": [
            {"action": "REVIEW_WEAK_TOPIC", "evidenceIds": ["F4"]},
            {"action": "CHECK_CLASS_NEEDS", "evidenceIds": ["F7"]},
        ],
    }


def structured_manifest(tmp_path: Path) -> Path:
    manifest = json.loads((ROOT / "deployment/model-manifest.teacher-7b-4060.json").read_text())
    manifest["taskSchemaPacks"] = {
        key: SCHEMA_PACK if key == TASK else "release2" if key == "STUDENT_STUDY_PLAN_ADJUSTMENT" else "release1"
        for key in manifest["promptVersions"]
    }
    manifest["promptVersions"]["STUDENT_LEARNING_ANALYSIS"] = "stu-learning-analysis-v3"
    manifest["promptVersions"]["STUDENT_STUDY_PLAN_ADJUSTMENT"] = "stu-study-adjust-v2"
    manifest["promptVersions"][TASK] = PROMPT_VERSION
    path = tmp_path / "teacher-structured-evidence-manifest.json"
    path.write_text(json.dumps(manifest), encoding="utf-8")
    return path


def structured_settings(monkeypatch: pytest.MonkeyPatch, manifest_path: Path):
    monkeypatch.setenv("AI_RUNTIME_TOKEN", "test-runtime-secret")
    monkeypatch.setenv("AI_MODEL_MANIFEST", str(manifest_path))
    monkeypatch.setenv("OLLAMA_BASE_URL", "http://ollama.test")
    return runtime_main.RuntimeSettings.from_env()


def request(input_data: dict | None = None) -> dict:
    return {
        "contractVersion": "1.0",
        "requestId": "ai_req_teacher_evidence_test",
        "task": TASK,
        "locale": "vi-VN",
        "input": input_data if input_data is not None else structured_input(),
    }


def test_teacher_candidate_manifest_selects_versioned_schema_and_prompt(tmp_path, monkeypatch):
    settings = structured_settings(monkeypatch, structured_manifest(tmp_path))

    definition = runtime_main.resolve_task_definition(TASK, settings, structured_input())

    assert definition["task_contract_version"] == TASK_CONTRACT_VERSION
    assert definition["schema_pack"] == SCHEMA_PACK
    assert definition["prompt_version"] == PROMPT_VERSION
    assert settings.prompt_versions[TASK] == PROMPT_VERSION
    assert settings.task_schema_packs[TASK] == SCHEMA_PACK


def test_candidate_teacher_request_uses_structured_schema_and_v1_envelope(tmp_path, monkeypatch):
    settings = structured_settings(monkeypatch, structured_manifest(tmp_path))
    candidate = structured_candidate()
    engine = FakeEngine(generated=json.dumps(candidate))
    app = TestClient(runtime_main.create_app(settings, engine))

    response = app.post("/v1/infer", json=request(), headers={"Authorization": "Bearer test-runtime-secret"})

    assert response.status_code == 200
    body = response.json()
    assert body["contractVersion"] == "1.0"
    assert body["requestId"] == "ai_req_teacher_evidence_test"
    assert body["task"] == TASK
    assert body["output"] == candidate
    assert body["runtime"]["promptVersion"] == PROMPT_VERSION
    assert engine.calls == 1
    assert engine.output_schemas[0]["properties"].keys() == {
        "taskContractVersion", "highlights", "attentionGroups", "recommendations"
    }
    assert "structured-evidence-v1" in engine.prompts[0]
    assert "Không viết câu nhận định" in engine.prompts[0]
    assert "evidenceId values are the only legal references" in engine.prompts[0]
    assert "Never use kind, scope, studentId, topicId, a metric, or a reason code" in engine.prompts[0]
    assert "attentionGroups must be copied exactly from the allowed choices below" in engine.prompts[0]
    assert "Each choice already has one exact student reason set" in engine.prompts[0]
    assert '"CHECK_CLASS_NEEDS":["F7"]' in engine.prompts[0]


def test_structured_prompt_has_explicit_action_reference_map_and_safe_empty_group_rule(tmp_path, monkeypatch):
    settings = structured_settings(monkeypatch, structured_manifest(tmp_path))
    definition = runtime_main.resolve_task_definition(TASK, settings, structured_input())

    prompt = runtime_main._prompt(TASK, request(), {"type": "object"}, definition)

    assert "REVIEW_WEAK_TOPIC" in prompt and '"REVIEW_WEAK_TOPIC":["F4"]' in prompt
    assert "REVIEW_CLASS_PROGRESS" in prompt and '"REVIEW_CLASS_PROGRESS":["F2","F3"]' in prompt
    assert "FOLLOW_UP_STUDENT_PROGRESS" in prompt and '"FOLLOW_UP_STUDENT_PROGRESS":["F6"]' in prompt
    assert "FOLLOW_UP_ATTENTION_REASON" in prompt and '"AVERAGE_SCORE_BELOW_60":["F5"]' in prompt
    assert "If the choices list is empty, return attentionGroups as an empty array" in prompt
    instructions = prompt.split("Input data:\n", maxsplit=1)[0]
    assert '"F1"' not in instructions and '"F2"' not in instructions


def test_structured_generation_schema_forbids_attention_groups_without_student_evidence(tmp_path, monkeypatch):
    settings = structured_settings(monkeypatch, structured_manifest(tmp_path))
    class_only_input = {
        "taskContractVersion": TASK_CONTRACT_VERSION,
        "evidenceCatalog": [
            {"evidenceId": "F1", "scope": "class", "kind": "CLASS_COMPLETION", "value": 55},
            {"evidenceId": "F2", "scope": "class", "kind": "OVERDUE_TASK_COUNT", "value": 1},
            {"evidenceId": "F3", "scope": "class", "kind": "CLASS_CONTEXT", "value": {"studentCount": 8}},
        ],
    }
    engine = FakeEngine(generated=json.dumps({
        "taskContractVersion": TASK_CONTRACT_VERSION,
        "highlights": ["F1"],
        "attentionGroups": [],
        "recommendations": [{"action": "CHECK_CLASS_NEEDS", "evidenceIds": ["F3"]}],
    }))
    app = TestClient(runtime_main.create_app(settings, engine))

    response = app.post(
        "/v1/infer",
        json=request(class_only_input),
        headers={"Authorization": "Bearer test-runtime-secret"},
    )

    assert response.status_code == 200
    output_schema = engine.output_schemas[0]
    assert output_schema["properties"]["attentionGroups"]["maxItems"] == 0
    assert json.loads(engine.prompts[0].split("Required JSON shape:\n", maxsplit=1)[1].splitlines()[0]) == output_schema
    assert "Allowed attention group choices (copy a subset exactly; max 5):\n[]" in engine.prompts[0]

    invalid = {
        "taskContractVersion": TASK_CONTRACT_VERSION,
        "highlights": ["F1"],
        "attentionGroups": [{"reasonCodes": ["COMPLETION_RATE_BELOW_50"], "evidenceIds": ["F1"]}],
        "recommendations": [{"action": "CHECK_CLASS_NEEDS", "evidenceIds": ["F3"]}],
    }
    assert not Draft202012Validator(output_schema).is_valid(invalid)

    next_response = app.post(
        "/v1/infer",
        json=request(),
        headers={"Authorization": "Bearer test-runtime-secret"},
    )
    assert next_response.status_code == 200
    assert engine.output_schemas[1]["properties"]["attentionGroups"]["maxItems"] == 5


def test_attention_group_options_are_catalog_derived_chunked_and_disjoint():
    catalog = []
    reason_sets = [
        ["AVERAGE_SCORE_BELOW_60"], ["COMPLETION_RATE_BELOW_50"], ["OVERDUE_TASKS_AT_LEAST_2"],
        ["AVERAGE_SCORE_BELOW_60", "COMPLETION_RATE_BELOW_50"],
        ["AVERAGE_SCORE_BELOW_60", "OVERDUE_TASKS_AT_LEAST_2"],
        ["COMPLETION_RATE_BELOW_50", "OVERDUE_TASKS_AT_LEAST_2"],
    ]
    for set_index, reasons in enumerate(reason_sets):
        student_count = 9 if set_index == 3 else 1
        for student_index in range(student_count):
            student_id = f"student-{set_index}-{student_index}"
            for reason_index, reason in enumerate(reasons):
                catalog.append({
                    "evidenceId": f"E{len(catalog) + 1}", "scope": "student", "kind": "ATTENTION_REASON",
                    "studentId": student_id, "value": reason,
                })
            if set_index == 3 and student_index == 0:
                catalog.append({
                    "evidenceId": f"E{len(catalog) + 1}", "scope": "student", "kind": "PROGRESS_WARNING",
                    "studentId": student_id, "value": {"actualProgress": 10, "expectedProgress": 50},
                })

    choices = runtime_main.build_structured_teacher_prompt_choices({"evidenceCatalog": catalog})
    groups = choices["attentionGroups"]
    assert len(groups) > 5
    assert all(len(group["reasonCodes"]) <= 3 and len(group["evidenceIds"]) <= 15 for group in groups)
    catalog_ids = {item["evidenceId"] for item in catalog}
    assert all(set(group["evidenceIds"]) <= catalog_ids for group in groups)
    assert all("PROGRESS_WARNING" not in group["reasonCodes"] for group in groups)

    owner_by_id = {item["evidenceId"]: item["studentId"] for item in catalog if item["kind"] == "ATTENTION_REASON"}
    owners_by_option = [{owner_by_id[item_id] for item_id in group["evidenceIds"]} for group in groups]
    assert all(owners_by_option[left].isdisjoint(owners_by_option[right])
               for left in range(len(groups)) for right in range(left + 1, len(groups)))
    two_reason_chunks = [group for group in groups if len(group["reasonCodes"]) == 2]
    assert sorted(len(group["evidenceIds"]) for group in two_reason_chunks) == [2, 2, 4, 14]


def test_structured_prompt_offers_only_value_compatible_catalog_references(tmp_path, monkeypatch):
    settings = structured_settings(monkeypatch, structured_manifest(tmp_path))
    definition = runtime_main.resolve_task_definition(TASK, settings, structured_input())
    prompt = runtime_main._prompt(TASK, request(), {"type": "object"}, definition)
    assert "Allowed attention group choices (copy a subset exactly; max 5)" in prompt
    assert "Allowed recommendation evidence by action" in prompt
    assert "REVIEW_CLASS_PROGRESS" in prompt
    assert "evidenceId" in prompt
    assert '"F1"' not in prompt.split("Input data:\n", maxsplit=1)[0]


def test_recommendation_reference_options_respect_value_compatibility():
    choices = runtime_main.build_structured_teacher_prompt_choices({"evidenceCatalog": [
        {"evidenceId": "A", "scope": "class", "kind": "CLASS_COMPLETION", "value": 100},
        {"evidenceId": "B", "scope": "class", "kind": "OVERDUE_TASK_COUNT", "value": 0},
        {"evidenceId": "C", "scope": "class", "kind": "OVERDUE_TASK_COUNT", "value": 1},
        {"evidenceId": "D", "scope": "class", "kind": "CLASS_CONTEXT", "value": {"studentCount": 5}},
    ]})

    assert choices["recommendationEvidenceByAction"]["REVIEW_CLASS_PROGRESS"] == ["C"]
    assert choices["recommendationEvidenceByAction"]["CHECK_CLASS_NEEDS"] == ["D"]


def test_candidate_teacher_requires_task_contract_marker_before_generation(tmp_path, monkeypatch):
    settings = structured_settings(monkeypatch, structured_manifest(tmp_path))
    engine = FakeEngine(generated=json.dumps(structured_candidate()))
    app = TestClient(runtime_main.create_app(settings, engine))
    body = request()
    del body["input"]["taskContractVersion"]

    response = app.post("/v1/infer", json=body, headers={"Authorization": "Bearer test-runtime-secret"})

    assert response.status_code == 400
    assert response.json()["contractVersion"] == "1.0"
    assert response.json()["requestId"] == body["requestId"]
    assert engine.calls == 0


def test_runtime_manifest_rejects_teacher_prompt_schema_pack_mismatch(tmp_path, monkeypatch):
    manifest = json.loads((ROOT / "deployment/model-manifest.teacher-7b-4060.json").read_text())
    manifest["taskSchemaPacks"] = {
        key: (SCHEMA_PACK if key == TASK else "release1") for key in manifest["promptVersions"]
    }
    path = tmp_path / "mismatched-teacher-manifest.json"
    path.write_text(json.dumps(manifest), encoding="utf-8")
    monkeypatch.setenv("AI_RUNTIME_TOKEN", "test-runtime-secret")
    monkeypatch.setenv("AI_MODEL_MANIFEST", str(path))

    with pytest.raises(RuntimeError, match="AI model manifest is invalid"):
        runtime_main.RuntimeSettings.from_env()


def test_teacher_generation_schema_remains_legacy_only(monkeypatch, tmp_path):
    calls = []
    original = runtime_main.teacher_generation_schema

    def tracked(input_data, schema):
        calls.append(input_data)
        return original(input_data, schema)

    monkeypatch.setattr(runtime_main, "teacher_generation_schema", tracked)
    legacy_app, legacy_engine = client()
    legacy_request = payload(TASK)
    legacy_response = legacy_app.post(
        "/v1/infer", json=legacy_request, headers={"Authorization": "Bearer test-runtime-secret"}
    )
    assert legacy_response.status_code == 200
    assert calls == [legacy_request["input"]]

    settings = structured_settings(monkeypatch, structured_manifest(tmp_path))
    candidate_engine = FakeEngine(generated=json.dumps(structured_candidate()))
    candidate_app = TestClient(runtime_main.create_app(settings, candidate_engine))
    candidate_response = candidate_app.post(
        "/v1/infer", json=request(), headers={"Authorization": "Bearer test-runtime-secret"}
    )

    assert candidate_response.status_code == 200
    assert calls == [legacy_request["input"]]
    assert legacy_engine.calls == 1
    assert candidate_engine.calls == 1


def test_candidate_schema_runtime_files_match_api_assets_and_manifest_binding(monkeypatch):
    api_schema_dir = ROOT / "apps/api/src/ai/schemas/teacher-evidence1"
    runtime_schema_dir = ROOT / "ai/app/schemas/teacher-evidence1"

    assert {path.name for path in api_schema_dir.glob("*.schema.json")} == {
        "teacher-class-analysis.input.schema.json",
        "teacher-class-analysis.output.schema.json",
    }
    assert {path.name for path in runtime_schema_dir.glob("*.schema.json")} == {
        "teacher-class-analysis.input.schema.json",
        "teacher-class-analysis.output.schema.json",
    }
    for schema_path in api_schema_dir.glob("*.schema.json"):
        assert (runtime_schema_dir / schema_path.name).read_bytes() == schema_path.read_bytes()

    manifest_path = ROOT / "deployment/model-manifest.teacher-structured-evidence-v3-candidate.json"
    manifest = json.loads(manifest_path.read_text())
    source_manifest = json.loads((ROOT / "deployment/model-manifest.teacher-7b-4060.json").read_text())
    assert manifest["modelName"] == source_manifest["modelName"]
    assert manifest["modelDigest"] == source_manifest["modelDigest"]
    assert manifest["ollama"]["options"] == source_manifest["ollama"]["options"]
    assert manifest["promptVersions"][TASK] == PROMPT_VERSION
    assert manifest["taskSchemaPacks"][TASK] == SCHEMA_PACK
    assert manifest["contractVersion"] == "1.0"
    selected_settings = structured_settings(
        monkeypatch,
        ROOT / "deployment/model-manifest.teacher-structured-evidence-v3-candidate.json",
    )
    assert selected_settings.prompt_versions[TASK] == PROMPT_VERSION
    assert selected_settings.task_schema_packs[TASK] == SCHEMA_PACK


@pytest.mark.parametrize("task", ["STUDENT_LEARNING_ANALYSIS", "ADMIN_FEEDBACK_GROUPING_STAGE1"])
def test_student_and_admin_tasks_remain_on_v10_envelope_and_release1(task: str):
    app, engine = client()
    body = payload(task)

    response = app.post("/v1/infer", json=body, headers={"Authorization": "Bearer test-runtime-secret"})

    assert response.status_code == 200
    assert response.json()["contractVersion"] == "1.0"
    assert response.json()["requestId"] == body["requestId"]
    assert response.json()["task"] == task
    assert engine.calls == 1
    assert TASK_CONTRACT_VERSION not in engine.prompts[0]
