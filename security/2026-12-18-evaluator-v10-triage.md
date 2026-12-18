# Evaluator v10: Aderyn results (2026-12-18)

`ARLVerifiedEvaluator.sol` changed for evaluator v10 (the vote starts only after the provider
approves the committee; an undecided vote closes as a disputable rejection; `configure` after an
early submission; a committee approval is refused while the evaluator is approved for the agent;
a challenger's bond the token refuses is credited to its stake, M-03). The baseline lines for this
file are replaced by the v10 line numbers. Earlier verdicts in
[2026-11-26-evaluator-v8-triage.md](2026-11-26-evaluator-v8-triage.md) and the files before it
stand for the code that moved; the results below are the ones v10 adds.

| Detector                      | v10 lines                                        | Verdict                     |
| ----------------------------- | ------------------------------------------------ | --------------------------- |
| `reentrancy-state-change`     | 281, 333, 395, 429, 476, 527, 578, 627, 662, 702 | Not exploitable (see below) |
| `costly-loop`                 | 351, 818, 839, 856                               | Bounded                     |
| `require-revert-in-loop`      | 351                                              | Intended                    |
| `large-numeric-literal`       | 148, 152, 442                                    | Constants, readable         |
| `literal-instead-of-constant` | 946, 971, 983                                    | Informational               |
| `unchecked-return`            | 577, 661                                         | Intended                    |

- `reentrancy-state-change`: every flagged line reads the escrow the evaluator is bound to at
  construction (`jobs.getJob`, `paymentToken`). That escrow is our own immutable `ARLJobs`; the
  calls are views and cannot re-enter. Line 395 (`approveCommittee`) is new in v10 and is the
  same read. The functions that move tokens are `nonReentrant`.
- `costly-loop` and `require-revert-in-loop`: the loops run over the committee, which
  `configure` caps at `MAX_COMMITTEE` (7). Line 856 is the new `_slashOffHash` loop. Reverting
  inside the `configure` loop is the intended way to refuse a bad committee member.
- `literal-instead-of-constant`: `32` is the size of one ABI word in the registry's return data,
  checked after each `staticcall`.
- `unchecked-return`: `_unlock` returns the burned amount; `finalize` and `expireDispute` call it
  only to release the bonds and do not need the amount.
