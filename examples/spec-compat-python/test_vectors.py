"""One test for each published case, plus independent boundary checks."""
from copy import deepcopy
from pathlib import Path
import pytest
from compat import (Invalid, canonical, digest, load_json, validate_task, validate_proof,
                    task_hash, committed_spec_hash, proof_hash, check_binding, submitted_deliverable)

SPEC = Path(__file__).resolve().parents[2] / "spec"
TASK = load_json(SPEC / "arl-task/v0.1.0/vectors.json")
PROOF = load_json(SPEC / "arl-proof/v0.1.0/vectors.json")
TASKS = {v["name"]: v["task"] for v in TASK["valid"]}


@pytest.mark.parametrize("v", TASK["valid"], ids=lambda v: v["name"])
def test_valid_task(v):
    validate_task(v["task"])
    assert task_hash(v["task"]) == v["taskHash"]
    assert committed_spec_hash(v["task"]) == v["committedSpecHash"]
    if v["task"]["workload"]["class"] == "reexec":
        assert committed_spec_hash(v["task"]) == TASK["reexecSpecHash"]


@pytest.mark.parametrize("v", TASK["invalid"], ids=lambda v: v["name"])
def test_invalid_task(v):
    with pytest.raises(Invalid) as e:
        validate_task(v["task"])
    assert v["error"] in str(e.value)


@pytest.mark.parametrize("v", PROOF["valid"], ids=lambda v: v["name"])
def test_valid_proof(v):
    p, t = v["proof"], TASKS[v["task"]]
    validate_proof(p)
    check_binding(t, p)
    assert proof_hash(p) == v["proofHash"]
    assert submitted_deliverable(t, p) == v["submittedDeliverable"]


@pytest.mark.parametrize("v", PROOF["invalid"], ids=lambda v: v["name"])
def test_invalid_proof(v):
    with pytest.raises(Invalid) as e:
        validate_proof(v["proof"])
    assert v["error"] in str(e.value)


@pytest.mark.parametrize("v", PROOF["mismatch"], ids=lambda v: v["name"])
def test_mismatched_binding(v):
    validate_proof(v["proof"])
    with pytest.raises(Invalid) as e:
        check_binding(TASKS[v["task"]], v["proof"])
    assert v["error"] in str(e.value)


def test_canonical_order_and_escaping():
    assert canonical({"z":1, "a":"é\n", "𐀀": True, "\ue000":None}) == '{"a":"é\\n","z":1,"𐀀":true,"\ue000":null}'
    assert canonical("\ud800") == '"\\ud800"'
    assert canonical("\ud800\udc00") == '"𐀀"'
    assert digest({"b":2,"a":1}) == digest({"a":1,"b":2})


@pytest.mark.parametrize("value",[1.0,2**53,-2**53, float("nan")])
def test_canonical_bad_numbers(value):
    with pytest.raises(Invalid):
        canonical(value)


def test_bool_not_int():
    t = deepcopy(TASKS["review-fallback"])
    t["verification"]["threshold"] = True
    with pytest.raises(Invalid):
        validate_task(t)


def test_budget_boundary():
    t = deepcopy(TASKS["review-fallback"])
    t["payment"]["budget"] = str(2**256-1)
    validate_task(t)
    t["payment"]["budget"] = str(2**256)
    with pytest.raises(Invalid):
        validate_task(t)


def test_duplicate_json(tmp_path):
    filename=tmp_path/"duplicate.json"
    filename.write_text('{"a":1,"a":2}')
    with pytest.raises(Invalid):
        load_json(filename)


def test_nonreexec_manifest_forbidden():
    p = deepcopy(PROOF["valid"][1]["proof"])
    p["result_manifest"] = deepcopy(PROOF["valid"][0]["proof"]["result_manifest"])
    with pytest.raises(Invalid, match="forbidden"):
        check_binding(TASKS["model-assisted-usdc"],p)


def test_max_bytes_inclusive():
    t = deepcopy(TASKS["reexec-arl"])
    p = deepcopy(PROOF["valid"][0]["proof"])
    p["deliverable"]["bytes"] = t["deliverable"]["max_bytes"]
    check_binding(t,p)


def test_chain_id():
    p = deepcopy(PROOF["valid"][0]["proof"])
    p["chain_id"] = 1
    with pytest.raises(Invalid):
        validate_proof(p)


def test_manifest_missing_output():
    p = deepcopy(PROOF["valid"][0]["proof"])
    p["result_manifest"]["outputs"][0]["sha256"] = None
    check_binding(TASKS["reexec-arl"], p)


def test_manifest_sorted_outputs():
    p = deepcopy(PROOF["valid"][0]["proof"])
    p["result_manifest"]["outputs"].append({"path":"a.json", "sha256":None})
    with pytest.raises(Invalid, match="sorted"):
        validate_proof(p)
