"""Independent offline checks of arl-task/1 and arl-proof/1 v0.1.0."""
import json
import re
from Crypto.Hash import keccak

MAX_SAFE = 2**53 - 1
MAX_UINT256 = 2**256 - 1
KINDS = {"result-manifest", "logs", "artifact", "attestation", "model-verdict"}


class Invalid(ValueError):
    pass


def require(condition, message):
    if not condition:
        raise Invalid(message)


def fields(value, required, optional=()):
    require(type(value) is dict, "expected object")
    extras = value.keys() - set(required) - set(optional)
    require(not extras, "unknown field " + ", ".join(sorted(extras)))
    missing = set(required) - value.keys()
    require(not missing, "missing field " + ", ".join(sorted(missing)))
    return value


def string(value, label, minimum=0, maximum=None, nonblank=False):
    require(type(value) is str, f"{label} must be a string")
    # JS UTF-16 units are the explicit interpretation for character limits.
    n = len(value.encode("utf-16-le", errors="surrogatepass")) // 2
    require(n >= minimum and (maximum is None or n <= maximum), f"{label} length")
    require(not nonblank or bool(value.strip()), f"{label} blank")
    return value


def match(value, pattern, label):
    require(type(value) is str and re.fullmatch(pattern, value) is not None, label)


def integer(value, label, lo=0, hi=MAX_SAFE):
    require(type(value) is int and lo <= value <= hi, f"{label} out of range")
    return value


def amount(value, label, maximum=None):
    match(value, r"[0-9]+", f"{label}: decimal string")
    # Do not convert huge strings to arbitrary integers unnecessarily.
    digits = value.lstrip("0")
    require(bool(digits), f"{label} must be above zero")
    if maximum is not None:
        bound = str(maximum)
        require(len(digits) < len(bound) or
                (len(digits) == len(bound) and digits <= bound), f"{label} exceeds bound")


def enum(value, choices, label):
    require(type(value) is str and value in choices, label)


def uri(value):
    match(value, r"(?:https|ipfs)://[^\s]+", "URI must use https or ipfs")


def media(value):
    match(value, r"[a-z0-9!#$&^_.+\-]+/[a-z0-9!#$&^_.+\-]+", "media type")


def hashhex(value, prefix=True):
    match(value, ("0x" if prefix else "") + r"[0-9a-f]{64}", "hash must be 64 lowercase hex")


def array(value, label, lo=0, hi=MAX_SAFE):
    require(type(value) is list and lo <= len(value) <= hi, label)
    return value


def quote(value):
    # json.dumps matches JSON.stringify escapes for ordinary strings. Escape
    # lone surrogates, but preserve all normal Unicode characters as UTF-8.
    normalized = value.encode("utf-16-le", "surrogatepass").decode("utf-16-le", "surrogatepass")
    encoded = json.dumps(normalized, ensure_ascii=False)
    return "".join(f"\\u{ord(c):04x}" if 0xD800 <= ord(c) <= 0xDFFF else c for c in encoded)


def canonical(value):
    if value is None:
        return "null"
    if type(value) is bool:
        return "true" if value else "false"
    if type(value) is int:
        integer(value, "canonical safe integer", -MAX_SAFE, MAX_SAFE)
        return str(value)
    if type(value) is str:
        return quote(value)
    if type(value) is list:
        return "[" + ",".join(map(canonical, value)) + "]"
    if type(value) is dict:
        require(all(type(k) is str for k in value), "keys must be strings")
        keys = sorted(value, key=lambda k: k.encode("utf-16-be", "surrogatepass"))
        return "{" + ",".join(quote(k) + ":" + canonical(value[k]) for k in keys) + "}"
    raise Invalid("canonical JSON permits safe integers only, no floats")


def digest(value):
    return "0x" + keccak.new(digest_bits=256, data=canonical(value).encode("utf-8")).hexdigest()


def validate_task(t):
    fields(t, ("version", "title", "description", "workload", "acceptance",
               "deliverable", "payment", "verification", "evidence"))
    require(t["version"] == "arl-task/1", "version")
    string(t["title"], "title", 1, 120, True)
    string(t["description"], "description", maximum=4000)
    w = fields(t["workload"], ("class",), ("spec_uri", "spec_hash"))
    enum(w["class"], {"reexec", "attested", "model-assisted", "review"}, "workload class")
    paired = "spec_uri" in w and "spec_hash" in w
    require(("spec_uri" in w) == ("spec_hash" in w), "needs spec_uri and spec_hash together")
    require(w["class"] != "reexec" or paired, "reexec needs spec_uri and spec_hash")
    if paired:
        uri(w["spec_uri"])
        hashhex(w["spec_hash"])
    ids = set()
    for r in array(t["acceptance"], "acceptance", 1, 20):
        fields(r, ("id", "rule"))
        match(r["id"], r"[a-z0-9-]{1,32}", "acceptance id")
        require(r["id"] not in ids, "acceptance repeats id")
        ids.add(r["id"])
        string(r["rule"], "rule", maximum=500)
    d = fields(t["deliverable"], ("media_type",), ("max_bytes",))
    media(d["media_type"])
    if "max_bytes" in d:
        integer(d["max_bytes"], "max_bytes", 1)
    p = fields(t["payment"], ("token", "budget", "deadline_hours"))
    enum(p["token"], {"ARL", "USDC"}, "payment token")
    amount(p["budget"], "budget", MAX_UINT256)
    integer(p["deadline_hours"], "deadline_hours", 1, 8760)
    v = fields(t["verification"], ("policy", "tier", "committee_size", "threshold",
                                  "vote_window_seconds", "challenge_window_seconds", "bond_floor"))
    match(v["policy"], r"arl-policy/1:[^\s]+", "policy must be arl-policy/1:<id>")
    enum(v["tier"], {"fallback", "reexecution", "attested"}, "tier")
    n = integer(v["committee_size"], "committee_size", 1, 7)
    q = integer(v["threshold"], "threshold", 1, n)
    if v["tier"] == "fallback":
        require(n == q == 1, "fallback exactly 1 of 1")
    else:
        require(q >= 2 and 2*q > n, "strict majority of at least 2")
    vote = integer(v["vote_window_seconds"], "vote_window_seconds", 600, 604800)
    challenge = integer(v["challenge_window_seconds"], "challenge_window_seconds", 86400, 2592000)
    require(3600*p["deadline_hours"] >= vote + 2*challenge, "deadline_hours must cover vote and challenge")
    amount(v["bond_floor"], "bond_floor")
    evidence = set()
    for kind in array(t["evidence"], "evidence", 1):
        enum(kind, KINDS, "evidence kind")
        require(kind not in evidence, "evidence repeats")
        evidence.add(kind)
    if w["class"] == "reexec":
        require(v["tier"] in {"reexecution", "fallback"}, "reexec needs reexecution or fallback tier")
        require("result-manifest" in evidence, "reexec needs result-manifest")
    if w["class"] == "attested":
        require(v["tier"] != "reexecution", "attested cannot use reexecution")
        require("attestation" in evidence, "attested needs attestation")
    if w["class"] == "model-assisted":
        require("model-verdict" in evidence, "model-assisted needs model-verdict")
    canonical(t)


def task_hash(t):
    validate_task(t)
    return digest(t)


def committed_spec_hash(t):
    validate_task(t)
    return t["workload"]["spec_hash"] if t["workload"]["class"] == "reexec" else digest(t)


def validate_manifest(m):
    # Referenced document: docs/reexecution-spec.md, Result section.
    fields(m, ("version", "spec_hash", "exit_code", "timed_out", "outputs"))
    require(m["version"] == "arl-reexec-result/1", "manifest version")
    hashhex(m["spec_hash"])
    integer(m["exit_code"], "exit_code", -MAX_SAFE)
    require(type(m["timed_out"]) is bool, "timed_out must be boolean")
    paths = []
    for o in array(m["outputs"], "outputs", 0, 64):
        fields(o, ("path", "sha256"))
        path = string(o["path"], "output path", 1)
        require(not any(part in {"", ".", ".."} for part in path.split("/")), "output path must be relative")
        paths.append(path)
        if o["sha256"] is not None:
            hashhex(o["sha256"], False)
    require(len(set(paths)) == len(paths), "duplicate output path")
    require(paths == sorted(paths, key=lambda s: s.encode("utf-16-be", "surrogatepass")), "outputs must be sorted by path")


def validate_proof(p):
    fields(p, ("version", "task_hash", "chain_id", "jobs", "job_id", "deliverable", "evidence"),
           ("result_manifest",))
    require(p["version"] == "arl-proof/1", "version")
    hashhex(p["task_hash"])
    require(type(p["chain_id"]) is int and p["chain_id"] == 8453, "chain_id")
    match(p["jobs"], r"0x[0-9a-fA-F]{40}", "jobs address")
    amount(p["job_id"], "job_id")
    d = fields(p["deliverable"], ("uri", "sha256", "media_type", "bytes"))
    uri(d["uri"])
    hashhex(d["sha256"], False)
    media(d["media_type"])
    integer(d["bytes"], "bytes")
    if "result_manifest" in p:
        validate_manifest(p["result_manifest"])
    for e in array(p["evidence"], "evidence", 0, 32):
        fields(e, ("kind", "uri", "sha256", "media_type"), ("model",))
        enum(e["kind"], KINDS, "kind")
        uri(e["uri"])
        hashhex(e["sha256"], False)
        media(e["media_type"])
        if e["kind"] == "model-verdict":
            require("model" in e, "model-verdict must name the model")
            m = fields(e["model"], ("name", "weights_sha256", "runtime"))
            string(m["name"], "model name", 1, nonblank=True)
            hashhex(m["weights_sha256"], False)
            string(m["runtime"], "runtime", 1, nonblank=True)
        else:
            require("model" not in e, "only model-verdict may name a model")
    canonical(p)


def check_binding(t, p):
    validate_task(t)
    validate_proof(p)
    require(p["task_hash"] == task_hash(t), "task_hash does not match")
    td, pd = t["deliverable"], p["deliverable"]
    require(pd["media_type"] == td["media_type"], "media type differs")
    require("max_bytes" not in td or pd["bytes"] <= td["max_bytes"], "larger than max_bytes")
    m = p.get("result_manifest")
    if t["workload"]["class"] == "reexec":
        require(m is not None, "reexec requires result-manifest")
        require(m["spec_hash"] == t["workload"]["spec_hash"], "spec_hash differs")
    else:
        require(m is None, "result-manifest forbidden for non-reexec")
    kinds = {e["kind"] for e in p["evidence"]}
    if m is not None:
        kinds.add("result-manifest")
    for kind in t["evidence"]:
        require(kind in kinds, f"required evidence missing: {kind}")


def proof_hash(p):
    validate_proof(p)
    return digest(p)


def submitted_deliverable(t, p):
    check_binding(t, p)
    return digest(p["result_manifest"]) if t["workload"]["class"] == "reexec" else digest(p)


def load_json(path):
    def unique(pairs):
        result = {}
        for k, v in pairs:
            require(k not in result, f"duplicate JSON field {k!r}")
            result[k] = v
        return result
    def invalid_number(s):
        raise Invalid(f"not a canonical integer: {s}")
    with open(path, encoding="utf-8") as f:
        return json.load(f, object_pairs_hook=unique, parse_float=invalid_number, parse_constant=invalid_number)
