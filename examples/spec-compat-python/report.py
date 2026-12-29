"""Emit machine-readable recorded observations, without network or ARL packages."""
import json
from pathlib import Path
from compat import (Invalid, load_json, validate_task, validate_proof, task_hash,
                    committed_spec_hash, proof_hash, check_binding, submitted_deliverable)

ROOT = Path(__file__).resolve().parents[2] / "spec"


def main():
    task = load_json(ROOT / "arl-task/v0.1.0/vectors.json")
    proof = load_json(ROOT / "arl-proof/v0.1.0/vectors.json")
    tasks = {v["name"]:v["task"] for v in task["valid"]}
    results = []
    for kind, data in (("task",task),("proof",proof)):
        for group in ("valid","invalid","mismatch"):
            for v in data.get(group, []):
                expected = {k:v[k] for k in ("taskHash","committedSpecHash","proofHash","submittedDeliverable") if k in v}
                if group != "valid":
                    expected = {"error_substring":v["error"]}
                actual = {}
                try:
                    if kind == "task":
                        validate_task(v["task"])
                        actual = {"taskHash":task_hash(v["task"]), "committedSpecHash":committed_spec_hash(v["task"])}
                    else:
                        validate_proof(v["proof"])
                        if group != "invalid":
                            t = tasks[v["task"]]
                            check_binding(t, v["proof"])
                            actual = {"proofHash":proof_hash(v["proof"]), "submittedDeliverable":submitted_deliverable(t,v["proof"])}
                    ok = group == "valid" and actual == expected
                except Invalid as exc:
                    actual = {"error":str(exc)}
                    ok = group != "valid" and expected["error_substring"] in actual["error"]
                results.append({"format":kind,"group":group,"name":v["name"],"expected":expected,
                                "actual":actual,"passed":ok})
    passed = sum(r["passed"] for r in results)
    print(json.dumps({"total":len(results),"passed":passed,"failed":len(results)-passed,"results":results},indent=2))
    return 0 if passed == len(results) else 1


if __name__ == "__main__":
    raise SystemExit(main())
