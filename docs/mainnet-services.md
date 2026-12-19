# Base Mainnet network services

Status: **the network services run on Base Mainnet.** Since 2026-12-19 the jobs escrows are
`ARLJobs` (v7 code) with the v11 verified evaluators (nonces 81 to 84, table below); the v10
escrows and evaluators (nonces 76 to 79) and the v9 ones (nonces 65 to 68) are retired; the compute
payment contract and the staking contract run since 2026-11-12 (nonces 31 and 32), and the first
staking reward period
is funded. The ARL app at arlcoin.io/app runs on Base
Mainnet. The ARL token, its Safes, vesting wallets and timelock are on Base Mainnet since
2026-10-24 ([mainnet-plan.md](mainnet-plan.md)).

| Step | Service                                          | Status                                                                    |
| ---- | ------------------------------------------------ | ------------------------------------------------------------------------- |
| 1    | Jobs escrows (ARL, USDC) and verified evaluators | Deployed (escrows and evaluators v11, 2026-12-19; v10 and v9 retired)     |
| 2    | Validators: keys, ETH for gas, staked ARL        | Running: 3 operator validators, stake moving to v11; first job 2026-11-21 |
| 3    | x402 per-use payments (`upto`)                   | IN DEVELOPMENT: built and tested on the local chain and a fork            |
| 4    | Staking rewards contract and its reward budget   | Deployed (nonce 32); 300,000 ARL period funded 2026-11-16                 |
| 5    | App and site on Base Mainnet                     | Done (2026-11-13)                                                         |

## Step 1: jobs escrow and verified evaluator

The contracts that run today are the last four rows of the table below (nonces 65 to 68). The
paragraphs that follow are the history of the earlier versions, in order.

Decision 2026-11-14 (roadmap D-1): move the jobs escrows to `ARLJobs` v3. Signed on 2026-11-16 at
nonces 33 to 36; `jobs-record-cli.ts` passed all nine checks for each pair on Base Mainnet (record
`contracts/deploy/base-mainnet-jobs.json`), and the app, SDKs, API and site use the new addresses.
The v2 escrows and v4 evaluators are retired; no job was ever created on them.

The evaluators are v5 (bug bounty reports of 2026-11-14 to 2026-11-16): a refund the token
refuses no longer blocks the bond settlement (`RefundDeferred`, the client uses `claimRefundTo`),
`expireDispute` closes a dispute the arbiter has not ruled on in time after the challenge window,
`finalize` settles a decided job after its deadline, the registry calls keep a gas reserve, and
the provider's ERC-8004 agent is bound when it approves the committee (`outcomesOf` counts every
recorded outcome). The plans were regenerated on a Base Mainnet fork; the addresses are
unchanged because they depend only on the deployer and the nonce.

Transactions from the deployer `0xe033104AE32fc7e13263B7AED577Ab20d6E47eAA`, signed on the app's
Deploy screen (`arlcoin.io/app/deploy/?plan=…`):

| Nonce | Plan file                                 | Creates                                                          | Address                                      | Status                     |
| ----: | ----------------------------------------- | ---------------------------------------------------------------- | -------------------------------------------- | -------------------------- |
|    19 | `8453-arbiter-safe` (`CreateArbiterSafe`) | Arbiter Safe, 2 of 3: Hakem 1, Hakem 2, Hakem 3                  | `0x8FF6c3aD0991Ac848BFf5d0acD78BBc5e190466f` | Deployed                   |
|    20 | none                                      | nothing (a plain ETH transfer by the owner)                      |                                              |                            |
|    21 | earlier `8453-verified-jobs`              | `ARLJobs`, paid in ARL (before the fix)                          | `0x6c8A7712010f951f5B03A11C24b46C8b18d5997F` | Retired: audit F-2/F-3     |
|    22 | `8453-verified-evaluator` (#94)           | `ARLVerifiedEvaluator` for it (before the fix)                   | `0x3a5dC803b84D5F150FCd2b070cb9D8a12BC35F34` | Retired: audit F-2/F-3     |
|    23 | `8453-verified-jobs-usdc`                 | `ARLJobs`, paid in USDC                                          | `0xc833140D2eE8607fd41662cffFAc557f3D535bE6` | Invalid                    |
|    24 | `8453-verified-jobs-usdc`                 | `ARLVerifiedEvaluator` for it, bonds in ARL                      | `0x4f7f61916d65ff9E7C5F62468a18E37d4Fb07FA7` | Invalid                    |
|    25 | `8453-verified-jobs-arl`                  | `ARLJobs`, paid in ARL                                           | `0x4664d58FAFFb6ab1cf36717c70058a323E2A98f9` | Invalid                    |
|    26 | `8453-verified-jobs-arl`                  | `ARLVerifiedEvaluator` for it, bonds in ARL                      | `0xa2f8945f301C46f2649b79Cd42A7eb1102e9009E` | Invalid                    |
|    23 | `8453-verified-jobs-usdc-v2`              | `ARLJobs`, paid in USDC (audit fixes)                            | `0xc833140D2eE8607fd41662cffFAc557f3D535bE6` | Retired: v3 2026-11-16     |
|    24 | `8453-verified-jobs-usdc-v2`              | `ARLVerifiedEvaluator` for it, bonds in ARL                      | `0x4f7f61916d65ff9E7C5F62468a18E37d4Fb07FA7` | Retired: report 2026-10-31 |
|    25 | `8453-verified-jobs-arl-v2`               | `ARLJobs`, paid in ARL (audit fixes)                             | `0x4664d58FAFFb6ab1cf36717c70058a323E2A98f9` | Retired: v3 2026-11-16     |
|    26 | `8453-verified-jobs-arl-v2`               | `ARLVerifiedEvaluator` for it, bonds in ARL                      | `0xa2f8945f301C46f2649b79Cd42A7eb1102e9009E` | Retired: report 2026-10-31 |
|    27 | `8453-verified-evaluator-arl-v3`          | `ARLVerifiedEvaluator` for the ARL escrow (acceptance fix)       | `0x817E13e512fF810B0ECe0EE278bf112a3947DAd6` | Retired: v4 2026-11-12     |
|    28 | `8453-verified-evaluator-usdc-v3`         | `ARLVerifiedEvaluator` for the USDC escrow (acceptance fix)      | `0x3F4EA7f388bcFf00267aEB21446ef005Fea784c9` | Retired: v4 2026-11-12     |
|    29 | `8453-verified-evaluator-arl-v4`          | `ARLVerifiedEvaluator` v4 for the ARL escrow                     | `0x5cA6dab18E6b9a5Cd44a4FfFBdf2c5BA3Cd87DfF` | Retired: v5 2026-11-16     |
|    30 | `8453-verified-evaluator-usdc-v4`         | `ARLVerifiedEvaluator` v4 for the USDC escrow                    | `0x8C017f24615AC749Ec7297FB07b14E558B670CFC` | Retired: v5 2026-11-16     |
|    31 | `8453-services`                           | `ComputePayment`, paid in ARL                                    | `0x1bFE932896fdd32175836a7364dcaf53d49EE464` | Deployed                   |
|    32 | `8453-services`                           | `ARLStakingRewards`, ARL, 180-day periods                        | `0x15e257009BE9B1875fbfa69D291320aaFE3fa102` | Deployed                   |
|    33 | `8453-verified-jobs-arl-v3`               | `ARLJobs` v3, paid in ARL (fund balance check, `claimRefundTo`)  | `0x9aE99bF9a59aF47E81346B7c0b93Cd2B610455fC` | Retired: v4 2026-11-27     |
|    34 | `8453-verified-jobs-arl-v3`               | `ARLVerifiedEvaluator` v5 for it, bonds in ARL                   | `0x6648e141cb7473822ddBd8bC039b91e5af3259B4` | Retired: v6 2026-11-19     |
|    35 | `8453-verified-jobs-usdc-v3`              | `ARLJobs` v3, paid in USDC                                       | `0xE3eA0EAEc3Cf9DA2d0856A0f784A4B1671AeFD04` | Retired: v4 2026-11-26     |
|    36 | `8453-verified-jobs-usdc-v3`              | `ARLVerifiedEvaluator` v5 for it, bonds in ARL                   | `0x6bFfdEace7d0B2F7711f604F0A5D2545be2961AF` | Retired: v6 2026-11-19     |
|    37 | none                                      | nothing from a plan (the deployer's nonce read 38 on 2026-11-19) |                                              |                            |
|    38 | `8453-verified-evaluator-arl-v6`          | `ARLVerifiedEvaluator` v6 for the ARL escrow at nonce 33         | `0xcF87CF8751648919b5A7F3b45795999dFDeE5861` | Retired: v7 2026-11-19     |
|    39 | `8453-verified-evaluator-usdc-v6`         | `ARLVerifiedEvaluator` v6 for the USDC escrow at nonce 35        | `0xc121c4fE9460c55d85dE0175C1C7045235f94c07` | Retired: v7 2026-11-19     |
|    40 | `8453-verified-evaluator-arl-v7`          | `ARLVerifiedEvaluator` v7 for the ARL escrow at nonce 33         | `0x0D160C869bd2a7AaEDd29e11fc60fdAEf21c3E28` | Retired: v8 2026-11-27     |
|    41 | `8453-verified-evaluator-usdc-v7`         | `ARLVerifiedEvaluator` v7 for the USDC escrow at nonce 35        | `0x7A00D45598Da7C13feEA8962fc1110FC4Db4D850` | Retired: v8 2026-11-27     |
|    53 | `8453-signal`                             | `RelationsLib`, a library of the zero-knowledge verifier         | `0xA7c9Dcd8dad85022f3F3ddA21a470C9c7765F368` | Deployed 2026-11-22        |
|    54 | `8453-signal`                             | The zero-knowledge verifier of the anonymous signals             | `0xcC7d37b1Cf9eFd560b6F594F3C4eDB03bEFB6F53` | Deployed 2026-11-22        |
|    55 | `8453-signal`                             | `ARLAnonymousSignal` with that verifier                          | `0x87C05cB26FFB56181ca561Dd9c11DD5D9d2ea2d4` | Deployed 2026-11-22        |
|    61 | `8453-verified-jobs-usdc-v4`              | `ARLJobs` v4, paid in USDC (refused provider payment deferred)   | `0xD6dB1b6CDe5b7f02556A387CE6d111e2A960a448` | Retired: v5 2026-11-27     |
|    62 | `8453-verified-jobs-usdc-v4`              | `ARLVerifiedEvaluator` v7 for it, bonds in ARL                   | `0x45236f5238192570D08E1A8fE890ddC0f23bC94A` | Retired: v8 2026-11-27     |
|    63 | `8453-verified-evaluator-arl-v8`          | `ARLVerifiedEvaluator` v8 for the ARL escrow at nonce 33         | `0xEA538EFb20a254a6Bd6a02FdEe651AE38F14C52e` | Retired: v9 2026-11-27     |
|    64 | `8453-verified-evaluator-usdc-v8`         | `ARLVerifiedEvaluator` v8 for the USDC escrow at nonce 61        | `0xB1E469DB9b9203514E7ff93E8b77f60CC74fbC29` | Retired: v9 2026-11-27     |
|    65 | `8453-verified-jobs-arl-v4`               | `ARLJobs` v5 code, paid in ARL (escrow refused as recipient)     | `0xa45f9eCC89444CbDdF84A17c0ff520C56Bea735f` | Retired: v10 2026-12-18    |
|    66 | `8453-verified-jobs-arl-v4`               | `ARLVerifiedEvaluator` v9 for it (configure after funding)       | `0x752B276908cBAd2646144d5363Af89690682Fc29` | Retired: v10 2026-12-18    |
|    67 | `8453-verified-jobs-usdc-v5`              | `ARLJobs` v5 code, paid in USDC (escrow refused as recipient)    | `0xcF00D2Df276D179234A75582eCaa9185342A61B8` | Retired: v10 2026-12-18    |
|    68 | `8453-verified-jobs-usdc-v5`              | `ARLVerifiedEvaluator` v9 for it, bonds in ARL                   | `0x5341Eb853d864B4E9968C855CCcB778a7B1EB0B3` | Retired: v10 2026-12-18    |
|    75 | `8453-work-certificate`                   | `ARLWorkCertificate` for both escrows of nonces 65 and 67        | `0x96A06c45A2c1F653CE7038c76438281ADCB7dc74` | Retired: v2 2026-12-18     |
|    76 | `8453-verified-jobs-arl-v5`               | `ARLJobs` v6 code, paid in ARL (review fixes of 2026-12-13)      | `0xDeF617Db8b0B031AD08Ff1F7F83c0c88753E67Ce` | Retired: v11 2026-12-19    |
|    77 | `8453-verified-jobs-arl-v5`               | `ARLVerifiedEvaluator` v10 for it                                | `0xa1EC6b1b64C406D978761CfFCE6cafbBE1D2410E` | Retired: v11 2026-12-19    |
|    78 | `8453-verified-jobs-usdc-v6`              | `ARLJobs` v6 code, paid in USDC (review fixes of 2026-12-13)     | `0xED33E6DB11d2cD639e89dbC9a1f790E45326aA85` | Retired: v11 2026-12-19    |
|    79 | `8453-verified-jobs-usdc-v6`              | `ARLVerifiedEvaluator` v10 for it, bonds in ARL                  | `0x21AC269d680E300986C1CfD9934F8F6aD436f055` | Retired: v11 2026-12-19    |
|    80 | `8453-work-certificate-v2`                | `ARLWorkCertificate` for the v9 and v10 pairs                    | `0xEE95c3c5BFc6E8D6517c7A18AaeE9c24F35aBfDB` | Retired: v3 2026-12-19     |
|    81 | `8453-verified-jobs-arl-v6`               | `ARLJobs` v7 code, paid in ARL (bug bounty sweep of 2026-12-19)  | `0xb1Ce4aad231F35fEDa052a0baBD997153B8E69D1` | Deployed 2026-12-19        |
|    82 | `8453-verified-jobs-arl-v6`               | `ARLVerifiedEvaluator` v11 for it                                | `0xb4e5957Db8A5718c5ed30249570dB11CD7A3d6b0` | Deployed 2026-12-19        |
|    83 | `8453-verified-jobs-usdc-v7`              | `ARLJobs` v7 code, paid in USDC (bug bounty sweep of 2026-12-19) | `0x5c1F7cD72B9Bd215D2b10f1517a41af5C816B39f` | Deployed 2026-12-19        |
|    84 | `8453-verified-jobs-usdc-v7`              | `ARLVerifiedEvaluator` v11 for it, bonds in ARL                  | `0xE139D5822Ef69be67427b0AA60C1572f3A0a909b` | Deployed 2026-12-19        |
|    85 | `8453-work-certificate-v3`                | `ARLWorkCertificate` for the v9, v10 and v11 pairs               | `0xeB82d0E796D9882eBf2db133D3Bc9352560F861a` | Deployed 2026-12-19        |

`8453-verified-jobs-usdc` and `8453-verified-jobs-arl` are invalid, do not use: they hold pre-audit
bytecode (before the audit fixes of 2026-10-28) and the deploy screen refuses them. Their `-v2`
replacements are built from the fixed code at the same nonces, so they create contracts at the same
addresses. Both `-v2` pairs were signed on 2026-10-31 and `jobs-record-cli.ts` passed all nine checks for each
on Base Mainnet; the record is `contracts/deploy/base-mainnet-jobs.json`. Rehearsal of the `-v2` plans (Base Mainnet fork, deployer
impersonated at nonce 23, nothing sent): every contract was created at the address above and
`jobs-record-cli.ts` passed all nine checks for each pair.
Every address follows from the deployer and its nonce: any other transaction from the deployer
before them shifts the addresses, and the Deploy screen then refuses the plan.

### Compute payment and staking

`8453-services` (`DeployMainnetServices`, nonces 31 and 32, after the v4 evaluators) creates
`ComputePayment` (per-second streams in ARL) and `ARLStakingRewards` (stake ARL, rewards in ARL,
180-day periods). Neither has an owner. Only the Community & Staking Safe
`0xfF12597A671ebAF0cAe37999EE659e03c4f444B5` (2 of 3) can fund a reward period; the first period
is 300,000 ARL (owner decision of 2026-11-01), funded by the Safe afterwards with `approve` and
`notifyRewardAmount`. Signed on 2026-11-12; `services-record-cli.ts` passed all ten checks on Base
Mainnet (record `contracts/deploy/base-mainnet-services.json`). The first reward period was funded by the Safe on 2026-11-16 (300,000 ARL, 0.01929 ARL per second, ends 2027-05-15). The funding batch is published for the Safe Transaction Builder at
[`arlcoin.io/app/safe-batches/8453-staking-fund-300k.safe-batch.json`](../apps/dapp/public/safe-batches/8453-staking-fund-300k.safe-batch.json)
(approve exactly 300,000 ARL, then `notifyRewardAmount`; checked by `safeBatches.test.ts` and
rehearsed on a Base Mainnet fork on 2026-11-14: rate 0.01929 ARL per second for 180 days). Rehearsal (Base Mainnet fork, v4 evaluators applied first, deployer
impersonated, nothing sent): both contracts were created at the addresses above,
`services-record-cli.ts` passed all ten checks, and the Safe funded 300,000 ARL (reward rate
0.01929 ARL per second for 180 days). After signing:

```sh
node packages/deploy/src/services-record-cli.ts <run.json> https://mainnet.base.org   contracts/deploy/deployments/8453-services.json
```

### Evaluator v6

`8453-verified-evaluator-arl-v6` (nonce 38) and `8453-verified-evaluator-usdc-v6` (nonce 39)
replace the v5 evaluators at nonces 34 and 36 for the `ARLJobs` v3 escrows already on chain, with
the same parameters. They carry four fixes from the bug bounty reports of 2026-11-16 to
2026-11-18:

- the arbiter cannot open a dispute it would then rule on (`ConflictOfInterest`);
- a rejection that is settled late (`finalize`, `resolve` or `expireDispute` after the deadline)
  still reaches the provider's ERC-8004 record;
- a provider that does not own the agent the client named cannot approve the committee, so it
  cannot hand the agent away first and keep the outcome off its record;
- when the arbiter overturns a rejection it names the deliverable it upheld, and members who
  approved any other hash lose their bonds, so approvals split across hashes no longer reject
  good work without risk.

Rehearsal (Base Mainnet fork at block 59,370,177, deployer impersonated at nonce 38, nothing
sent): both evaluators were created at the addresses above and `jobs-record-cli.ts` passed all
nine checks for each. Sign the ARL plan first, then the USDC plan; any other transaction from the
deployer before them shifts the addresses, and the Deploy screen then refuses the plans. No job
was ever created on the v5 evaluators (`jobCounter() == 0` on both escrows, read on 2026-11-19),
so no job migrates; the three pilot validators unstake from v5 and stake on v6 after the
deployment, and the app, SDKs and API move to the new addresses in a follow-up change.

Deployed on 2026-11-19 from the deployer at nonces 38 and 39, at the planned addresses (creation
blocks 59,461,386 and 59,461,475). `jobs-record-cli.ts` passed all nine checks for each on Base
Mainnet, and the app, SDKs, API and record point at v6 from this change on. The v5 evaluators stay
on the event watch list until the pilot validators have withdrawn their stakes from them.

### Evaluator v7

`8453-verified-evaluator-arl-v7` (nonce 40) and `8453-verified-evaluator-usdc-v7` (nonce 41)
replace the v6 evaluators for the same `ARLJobs` v3 escrows, with the same parameters. They carry
three fixes from the bug bounty reports of 2026-11-19:

- a rejection that is refunded with `claimRefund` and closed with `release`, instead of
  `finalize`, still reaches the provider's ERC-8004 record;
- `configure` needs the job's provider to be named, so a committee member or the arbiter cannot
  be named provider afterwards and leave the job without a way to be evaluated;
- `configure` refuses an ERC-8004 agent id the provider does not own (when the registry answers),
  so a mistyped id is caught while the client can still correct it, instead of `approveCommittee`
  refusing it after the job is funded.

Rehearsal (Base Mainnet fork at block 59,562,506, deployer impersonated at nonce 40, nothing
sent): both evaluators were created at the addresses above and `jobs-record-cli.ts` passed all
nine checks for each. Sign the ARL plan first, then the USDC plan; any other transaction from the
deployer before them shifts the addresses, and the Deploy screen then refuses the plans. No job
was ever created on the v6 evaluators (`jobCounter() == 0` on both escrows, read on 2026-11-19),
so no job migrates; the pilot validators stake on v7 after the deployment.

Signed on 2026-11-19 at nonces 40 and 41 (blocks 59,577,368 and 59,579,724);
`jobs-record-cli.ts` passed all nine checks for each on Base Mainnet. The app, SDKs, API, record
and event watch point at v7 from this change on; the v6 evaluators are retired (no job was ever
created on them).

### USDC escrow v4 and evaluator v8

`8453-verified-jobs-usdc-v4` (nonces 61 and 62) replaces the USDC escrow at nonce 35 and its
evaluator: when USDC refuses the provider of an approved job, the job still completes, the payment
waits in the escrow (`unpaidOf`) and the provider takes it with `claimPaymentTo` (security report
2026-11-26). Signed on 2026-11-26; `jobs-record-cli.ts` passed all nine checks on Base Mainnet. No
job was ever created on the USDC escrow at nonce 35, so nothing migrates.

`8453-verified-evaluator-arl-v8` (nonce 63, for the ARL escrow at nonce 33) and
`8453-verified-evaluator-usdc-v8` (nonce 64, for the USDC escrow at nonce 61) carry two fixes:

- when the arbiter overturns a rejection and members approved, the upheld hash must be one of
  theirs, so a mistyped ruling cannot slash every approving member (report 2026-11-20);
- once a vote that has not started can no longer fit before the deadline (a late submission),
  `release` frees the accepted bonds at once, nobody slashed (report 2026-11-19).

Rehearsal (Base Mainnet fork, deployer impersonated at nonce 63, nothing sent): both evaluators
were created at the addresses above and `jobs-record-cli.ts` passed all eleven checks for each,
including the arbiter's owners against the approved record. Sign the ARL plan first, then the USDC
plan. Validators move their stake from the v7 evaluator to the v8 evaluator after the deployment.

Signed on 2026-11-27 at nonces 63 and 64; `jobs-record-cli.ts` passed all eleven checks for each
on Base Mainnet. The app, SDKs, API, record and event watch point at v8 from this change on.

### Escrows and evaluator v11 (bug bounty sweep of 2026-12-19)

`8453-verified-jobs-arl-v6` (nonces 81 and 82) and `8453-verified-jobs-usdc-v7` (nonces 83 and 84)
carry every finding of the bug bounty ledger closed on all its paths: an approval names the
deliverable the provider submitted (`ARLJobs.deliverableOf`); the evaluator, the escrow, the slash
sink and the tokens cannot be committee members; neither the escrow nor its payment token can be the
evaluator or the provider; `claimPaymentTo` and `claimRefundTo` refuse the evaluator and the payment
token as recipient; a reputation write the registry refuses is counted in `unrecordedOf` and anyone
writes it later with `retryFeedback`. Write-up: `security/2026-12-19-evaluator-v11-triage.md`.

Rehearsal (Base Mainnet fork, deployer impersonated at nonce 81, nothing sent): all four contracts
were created at the addresses above, and the 42 checks of `scripts/simulate-verified-jobs.mjs` passed.
Signed on 2026-12-19 at nonces 81 to 84 (escrow blocks 72,464,909 and 72,465,798, evaluator blocks
72,465,497 and 72,465,882); `jobs-record-cli.ts` passed every check for each on Base Mainnet. The
USDC pair on BNB Smart Chain, OP Mainnet and Polygon PoS was redeployed with the same code at
nonces 3 and 4 the same day (escrow `0x3A38E4Bb20bb88766fd3E814bb1F0203cd3C3268`, evaluator
`0x936D86E3b79E42Bb38B5BE5ccda128b35b868090` on each chain; deployed code matches the build).
Validators move their stake to the v11 evaluators; jobs opened on v10 or v9 still settle there.

### Escrows and evaluator v10 (QIV)

Retired on 2026-12-19 by the v11 release: no new job opens on the four contracts of nonces 76 to 79;
jobs already opened there still settle on them.

### ARL escrow v4, USDC escrow v5 and evaluator v9

Retired on 2026-12-18 by the v10 release (QIV): no new job opens on these four contracts; jobs
already opened there still settle on them.

`8453-verified-jobs-arl-v4` (nonces 65 and 66) and `8453-verified-jobs-usdc-v5` (nonces 67 and 68)
carry the fixes of the security reports of 2026-11-27: `configure` also runs on a job funded before
it was configured (until the work is submitted), and `claimRefundTo` and `claimPaymentTo` refuse the
escrow itself as recipient. Write-up: `security/2026-11-27-escrow-recipient-and-late-configure.md`.

Rehearsal (Base Mainnet fork at block 63,050,970, deployer impersonated at nonce 65, nothing sent):
all four contracts were created at the addresses above and `jobs-record-cli.ts` passed every check
for each escrow. Signed on 2026-11-27 at nonces 65 to 68 (evaluator blocks 63,068,869 and 63,068,959);
`jobs-record-cli.ts` passed every check for each on Base Mainnet, and the pilot validators moved their
stake to the ARL evaluator v9 the same day. Sign the ARL plan first, then the USDC plan. Validators move their stake to the
new evaluators after the deployment; the escrows of nonces 33 and 61 stay on the event watch list.

### Work certificate

`8453-work-certificate` (nonce 75) creates `ARLWorkCertificate`, the soulbound certificate (ERC-721 with
ERC-5192) of a job that the verified evaluator approved. It has no owner and no admin. It lists two
pairs: index 0 the ARL escrow `0xa45f…735f` with its evaluator `0x752B…Fc29`, index 1 the USDC escrow
`0xcF00…61B8` with its evaluator `0x5341…B0B3`. Anyone may call `mint(escrow, jobId)` for an approved
job; the certificate goes to the job's provider and can never be transferred.

Signed on 2026-12-08 at nonce 75, block 67,633,583, transaction
`0x49f4e521d989358a25eab389a3f401a8ed2611334fda71e2f7165e9d2cddc2d5`. Checked on Base Mainnet the same
day: `escrowCount()` is 2 and `escrowAt(0)` and `escrowAt(1)` return the two pairs above.

`8453-work-certificate-v3` (nonce 85, 2026-12-19, block 72,468,367, transaction
`0xc1c780f073719500c0a29dd1bbd850062799c44a7f16a84d5d96e7b7dcb7f067`) creates the certificate at
`0xeB82d0E796D9882eBf2db133D3Bc9352560F861a` with six pairs: indexes 0 and 1 the v9 escrows, 2 and 3
the v10 escrows, 4 and 5 the v11 escrows, each with its evaluator. `escrowAt(5)` was read on Base
Mainnet the same day and returns the v11 USDC pair. Jobs of every listed escrow can be certified.

### Evaluator v4

`8453-verified-evaluator-arl-v4` (nonce 29) and `8453-verified-evaluator-usdc-v4` (nonce 30) replace
the evaluators at nonces 27 and 28 for the escrows already on chain, with the same parameters.
Rehearsal (Base Mainnet fork, deployer impersonated at nonce 29, nothing sent): both evaluators
were created at the addresses above and `jobs-record-cli.ts` passed all nine checks for each. Sign
the ARL plan first, then the USDC plan; any other transaction from the deployer before them shifts
the addresses, and the Deploy screen then refuses the plans. Both were signed on 2026-11-12 and `jobs-record-cli.ts` passed all nine checks for each on Base
Mainnet; the evaluators at nonces 27 and 28 are retired.

### Acceptance fix (security report 2026-10-31)

The `-v3` evaluators were signed on 2026-11-01 at nonces 27 and 28, `jobs-record-cli.ts` passed all
nine checks for each on Base Mainnet, and both are source-verified on Basescan. The record is
`contracts/deploy/base-mainnet-jobs.json`.

The `-v2` plans were signed and executed: the escrows at nonces 23 and 25 carry the audit fixes
and stay in service. Their evaluators (nonces 24 and 26) closed acceptance as soon as voting
started, and anyone can start it once a job is submitted (`startVoting`, or the first vote). With
fewer than `threshold` members accepted by then, no decision could be reached: the client was
refunded after one vote window and the provider, who had delivered, was not paid. Read on
2026-10-31 from `https://mainnet.base.org`: both escrows have `jobCounter() == 0` and no token
balance, and both evaluators hold no stake, so nothing is at risk and nothing has to migrate.

- `ARLVerifiedEvaluator`: a member can accept until the vote window ends (and before a decision);
  before the vote starts the deadline check still applies. A member who accepts late and does not
  vote is slashed like any absent member.
- Validators (`packages/verifier`): the watch pass also accepts a job that is already Submitted,
  and a reverted transaction is never logged as accepted or voted.
- SDK: `submitDeliverable` refuses until `threshold` members have accepted (`waitForAcceptance`,
  `acceptedCount`); `BASE_MAINNET_VERIFIED` points to the new evaluator at nonce 27.

Escrows are independent of evaluators (each job names its own), so only the two evaluators are
replaced, for the escrows already on chain (`DeployMainnetVerifiedJobs` with `ARL_JOBS`). Sign
`8453-verified-evaluator-arl-v3` (nonce 27) first, then `8453-verified-evaluator-usdc-v3`
(nonce 28); any other transaction from the deployer before them shifts the addresses, and the
Deploy screen then refuses the plans. Rehearsal (Base Mainnet fork at block 53,323,835, deployer
impersonated, nothing sent): both evaluators were created at the addresses above with the same
parameters as the ones they replace, and `jobs-record-cli.ts` passed all nine checks for each.
Then run `jobs-record-cli.ts` for each plan as below (record files `8453-jobs.json` and
`8453-jobs-usdc.json`) and verify the source on Basescan.

### Deadline fix (security report 2026-10-25)

The pair at nonces 21 and 22 was built before two reports on the job deadline. Contracts cannot be
upgraded, so the fix ships as new contracts; the retired pair holds no jobs and no app, SDK or
document points to it any more.

- `ARLJobs`: from `expiredAt` on the evaluator can no longer complete or reject a funded job, so
  after the deadline the escrow can only go back to the client (`claimRefund`). The outcome no
  longer depends on which transaction lands first.
- `ARLVerifiedEvaluator`: members can only accept, and voting can only start, while the vote
  window and two challenge windows still end before the deadline. A decision therefore always
  ends its challenge window at least one challenge window before the deadline, and anyone can
  finalize it in that time; a client who funds late cannot void an approved job. An undecided
  vote can be closed after the deadline too, and absent members are still slashed.
- SDK: `fundVerifiedJob` and `checkFundedJob` refuse a job whose evaluation no longer fits before
  its deadline (`checkEvaluationFits`).

Rehearsal (Base Mainnet fork at block 53,295,431, deployer impersonated, nothing sent): both plans
created their contracts at the addresses above, the code matches the plan files byte for byte, and
`jobs-record-cli.ts` passed all nine checks for each pair.

Jobs are paid in ARL or in USDC, one escrow each; validators stake and bond in ARL for both. The
evaluator for the escrow paid in USDC is deployed with ARL as its stake token: a budget in dollars
cannot be compared with a bond in ARL, so there the bond is the floor the job sets (at least
100 ARL) rather than a tenth of the budget. The runs are recorded in
`contracts/deploy/deployments/8453-jobs-usdc.json` and `8453-jobs.json`.

Fixed parameters (no owner can change them later):

- Payment tokens: ARL `0xde91E6f39D50bBd875f831dcc1134A3D7f3aaDb4` and USDC
  `0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913`. Stake token: ARL.
- Shortest challenge window a job may set: 24 hours.
- Smallest validator bond per job: 100 ARL. For the escrow paid in ARL a job's bond is the larger
  of the job's floor and a tenth of its budget; for the escrow paid in USDC it is the job's floor.
- Disputes: the arbiter Safe above (three separate signers, two must sign). Slashed bonds go to
  `0x000000000000000000000000000000000000dEaD`.
- ERC-8004 v2.0.0 registries on Base: identity `0x8004A169FB4a3325136EB29fA0ceB6D2e539a432`,
  reputation `0x8004BAa17C55a88189AE136b182e5fdA19dE9b63`.

After signing, for each plan:

```sh
node packages/deploy/src/jobs-record-cli.ts <run.json> https://mainnet.base.org \
  contracts/deploy/deployments/8453-jobs-usdc.json   # 8453-jobs.json for the ARL pair
```

then source verification of both contracts on Basescan. Like every deployment record, these files
stay out of git (`contracts/deploy/deployments/` is ignored).
