# Independent Python spec compatibility check

An offline, spec-only check of `arl-task/1` and `arl-proof/1` v0.1.0.
It reads the repository's published JSON vectors directly, rather than copying
them or importing the ARL reference packages. No wallet, private data, chain,
network access, or execution of a described workload is used at runtime.

## Reproduce

From the repository root, with Python 3.12:

```sh
python -m venv .venv-spec-compat
. .venv-spec-compat/bin/activate
python -m pip install -r examples/spec-compat-python/requirements.txt
python -m pytest -q examples/spec-compat-python
python examples/spec-compat-python/report.py
```

Dependency installation requires access to PyPI (or the same pinned wheels);
the check itself is offline. The JSON report has an individual expected and
actual outcome for each published vector, and returns a nonzero exit status
on any difference. Pytest also exercises independent boundary cases.
PyCryptodome supplies Keccak-256, not NIST SHA3-256.

## Sources and results

Source snapshot: `d4541b3b57238a7848aecb2e11856b39f7e2db36`.
Text sources: both v0.1.0 specification READMEs under `spec/`, and
`docs/reexecution-spec.md` for the referenced result manifest and canonical
key ordering. No reference implementation was used.

| Group | Cases | Matched |
| --- | ---: | ---: |
| Task / valid | 3 | 3 |
| Task / invalid | 13 | 13 |
| Proof / valid | 2 | 2 |
| Proof / invalid | 6 | 6 |
| Proof / mismatched binding | 6 | 6 |
| **Total** | **30** | **30** |

Python 3.12, pytest 8.4.2: 43 total tests passed (30 published vectors,
13 independent cases). The vector error substring comparisons are diagnostic,
not assertions that a particular wording is mandated by the specification.

## Ambiguities and scope limits

No disagreement between the checked vectors and the stated rules was observed.
These are the interpretive choices identified from the text; observed vector
agreement is not proof that untested inputs behave the same across SDKs.

- Canonical keys are sorted by UTF-16 code unit, per the referenced reexecution
  text, not Python's default Unicode code point order. Strings preserve
  Unicode without normalization; unpaired surrogates are escaped. Safe
  integer range is ±(2^53−1). We reject parsed floating-point representations
  including `1.0` and duplicate JSON object keys; the task/proof texts do not
  explicitly say whether integral numeric tokens with a fractional/exponent
  spelling or duplicate input keys are accepted.
- The task text gives character bounds but does not define character counting
  or Unicode whitespace; this implementation uses UTF-16 units and Python
  whitespace trimming for nonblank checks. The vectors are ASCII at these
  boundaries.
- Task acceptance IDs are nonempty; decimal strings contain ASCII digits and
  may have leading zeros. Policy IDs are nonempty and contain no whitespace.
  Exact policy-ID grammar, decimal leading-zero policy, and maximum sizes of
  `bond_floor` and proof `job_id` are not specified. The explicit uint256
  bound is enforced for the budget.
- URI syntax is checked for the specified scheme and a nonempty non-whitespace
  remainder, without resolving it; the documents do not define URL/IPFS CID
  grammar or whether normalization is required. Media types are interpreted
  as a lowercase bare type/subtype (no parameters). Proof bytes are treated
  as nonnegative safe integers, and Base addresses as a 20-byte 0x hex
  string, without requiring checksums. Exact grammars and invalid-address
  semantics are not specified by the proof table.
- Proof evidence array may be empty if the bound task does not require an
  item supplied by evidence; only task evidence is explicitly nonempty and
  unique. Proof evidence duplicates are not prohibited in the text.
  Model name and runtime are nonblank strings; limits are unspecified.
- The proof refers to `arl-reexec-result/1`; the referenced reexecution
  document specifies sorted output paths and permits null digests for absent
  files. The check interprets sorted paths as UTF-16 ordered, rejects
  duplicates and non-relative paths, and applies the document's 64 output
  limit. Sorting collation, nested unknown-field policy and precise output
  path grammar are not fully enumerated; the sample covers a single output.
- This is format and binding compatibility, not validator execution, a
  contract check, payment verification, or validation of URI contents.
  The proof spec expressly assigns fetching and byte-integrity checking to
  validators; the sample digests are placeholders. No URI is accessed.

The independent extra tests cover encoding/order, safe integer and boolean
boundaries, budget bounds, duplicate keys, forbidden manifest, inclusive
size bound, chain ID, null output digest, and path order.
