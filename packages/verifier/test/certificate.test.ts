import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { Address, PublicClient } from "viem";

import {
  certificateDue,
  certificateTarget,
  mintMissingCertificates,
  type CertificateTarget,
  type Wallet,
} from "../src/index.ts";

const CERT: Address = "0xEE95c3c5BFc6E8D6517c7A18AaeE9c24F35aBfDB";
const ARL_JOBS: Address = "0xDeF617Db8b0B031AD08Ff1F7F83c0c88753E67Ce";
const ARL_EVAL: Address = "0xa1EC6b1b64C406D978761CfFCE6cafbBE1D2410E";
const USDC_JOBS: Address = "0xED33E6DB11d2cD639e89dbC9a1f790E45326aA85";
const USDC_EVAL: Address = "0x21AC269d680E300986C1CfD9934F8F6aD436f055";
const OTHER: Address = "0x1111111111111111111111111111111111111111";
const ZERO: Address = "0x0000000000000000000000000000000000000000";

interface FakeJob {
  status: number;
  evaluator: Address;
}

/** A chain with the certificate listing both escrows, `jobs` on the ARL escrow, `minted` ids. */
function chain(jobs: FakeJob[], minted: Set<bigint>) {
  const sent: bigint[] = [];
  const client = {
    getChainId: () => Promise.resolve(8453),
    waitForTransactionReceipt: () => Promise.resolve({ status: "success" }),
    readContract: (a: { functionName: string; args?: readonly bigint[] }) => {
      const [x, y] = a.args ?? [];
      switch (a.functionName) {
        case "escrowCount":
          return Promise.resolve(2n);
        case "escrowAt":
          return Promise.resolve(x === 0n ? [ARL_JOBS, ARL_EVAL] : [USDC_JOBS, USDC_EVAL]);
        case "getJob": {
          const job = jobs[Number(x) - 1];
          if (job === undefined) return Promise.reject(new Error("no job"));
          return Promise.resolve({ client: OTHER, ...job });
        }
        case "tokenIdOf":
          return Promise.resolve(((x ?? 0n) << 128n) | (y ?? 0n));
        case "ownerOf":
          return minted.has(x ?? -1n)
            ? Promise.resolve(OTHER)
            : Promise.reject(new Error("ERC721NonexistentToken"));
        default:
          return Promise.reject(new Error(`unexpected ${a.functionName}`));
      }
    },
  } as unknown as PublicClient;
  const wallet = {
    writeContract: (a: { args: readonly bigint[] }) => {
      const [, jobId] = a.args;
      sent.push(jobId ?? 0n);
      minted.add(jobId ?? 0n);
      return Promise.resolve(`0x${"ab".repeat(32)}`);
    },
  } as unknown as Wallet;
  return { client, wallet, sent };
}

describe("work certificate: what a validator mints", () => {
  it("finds the index of its own escrow, and none for an evaluator the certificate does not list", async () => {
    const { client } = chain([], new Set());
    assert.deepEqual(await certificateTarget(client, CERT, USDC_EVAL), {
      certificate: CERT,
      escrowIndex: 1n,
      jobs: USDC_JOBS,
      evaluator: USDC_EVAL,
    });
    assert.equal(await certificateTarget(client, CERT, OTHER), null);
  });

  it("is due only for a completed job of this evaluator that has no certificate yet", async () => {
    const target: CertificateTarget = {
      certificate: CERT,
      escrowIndex: 0n,
      jobs: ARL_JOBS,
      evaluator: ARL_EVAL,
    };
    const { client } = chain(
      [
        { status: 3, evaluator: ARL_EVAL },
        { status: 5, evaluator: ARL_EVAL },
        { status: 3, evaluator: OTHER },
        { status: 3, evaluator: ARL_EVAL },
      ],
      new Set([4n]),
    );
    assert.equal(await certificateDue(client, target, 1n), true);
    assert.equal(await certificateDue(client, target, 2n), false, "expired, not completed");
    assert.equal(await certificateDue(client, target, 3n), false, "judged by someone else");
    assert.equal(await certificateDue(client, target, 4n), false, "already certified");
  });

  it("mints every missing certificate once and stops at the first id the escrow lacks", async () => {
    const target: CertificateTarget = {
      certificate: CERT,
      escrowIndex: 0n,
      jobs: ARL_JOBS,
      evaluator: ARL_EVAL,
    };
    const { client, wallet, sent } = chain(
      [
        { status: 3, evaluator: ARL_EVAL },
        { status: 5, evaluator: ARL_EVAL },
        { status: 3, evaluator: ARL_EVAL },
      ],
      new Set([3n]),
    );
    assert.equal(await mintMissingCertificates(wallet, client, target), 1);
    assert.deepEqual(sent, [1n]);
    assert.equal(await mintMissingCertificates(wallet, client, target), 0, "nothing twice");
  });

  it("stops at an empty job slot", async () => {
    const target: CertificateTarget = {
      certificate: CERT,
      escrowIndex: 0n,
      jobs: ARL_JOBS,
      evaluator: ARL_EVAL,
    };
    const { client, wallet } = chain([{ status: 3, evaluator: ARL_EVAL }], new Set());
    const empty = {
      ...client,
      readContract: (a: { functionName: string; args?: readonly bigint[] }) =>
        a.functionName === "getJob"
          ? Promise.resolve({ client: ZERO, status: 0, evaluator: ZERO })
          : client.readContract(a as never),
    } as unknown as PublicClient;
    assert.equal(await mintMissingCertificates(wallet, empty, target), 0);
  });
});
