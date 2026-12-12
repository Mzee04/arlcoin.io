// The work certificate (ARLWorkCertificate, docs/mainnet-services.md "Work certificate"): a
// soulbound token for a job that ARL's verified evaluator approved and the escrow paid out. It
// lists the ARL escrow at index 0 and the USDC escrow at index 1 with their evaluators v9, and the
// same escrows at indexes 2 and 3 with their evaluators v10. Anyone may mint it; it always goes to
// the job's provider. Base Mainnet only.

import { isAddressEqual, parseAbi } from "viem";
import type { Address } from "viem";

import type { Job, JobTokenSymbol } from "./jobs.ts";

export const WORK_CERTIFICATE: Address = "0xED33E6DB11d2cD639e89dbC9a1f790E45326aA85";

export const workCertificateAbi = parseAbi([
  "function mint(uint256 escrow, uint256 jobId) returns (uint256)",
  "function ownerOf(uint256 tokenId) view returns (address)",
]);

/** The certificate's indexes of each escrow, each with the verified evaluator it requires. */
export const CERTIFIED_ESCROWS: Record<
  JobTokenSymbol,
  readonly { index: bigint; evaluator: Address }[]
> = {
  ARL: [
    { index: 0n, evaluator: "0x752B276908cBAd2646144d5363Af89690682Fc29" },
    { index: 2n, evaluator: "0xDeF617Db8b0B031AD08Ff1F7F83c0c88753E67Ce" },
  ],
  USDC: [
    { index: 1n, evaluator: "0x5341Eb853d864B4E9968C855CCcB778a7B1EB0B3" },
    { index: 3n, evaluator: "0xa1EC6b1b64C406D978761CfFCE6cafbBE1D2410E" },
  ],
};

/** The token id of a job's certificate: the escrow index above the job id (tokenIdOf). */
export function certificateTokenId(escrowIndex: bigint, jobId: bigint): bigint {
  return (escrowIndex << 128n) | (jobId & ((1n << 128n) - 1n));
}

/**
 * The escrow index under which a job can be certified, or null: only a completed job that the
 * escrow's verified evaluator decided earns one.
 */
export function certifiableIndex(job: Pick<Job, "status" | "evaluator" | "token">): bigint | null {
  if (job.status !== "Completed") return null;
  const listed = CERTIFIED_ESCROWS[job.token ?? "ARL"].find((e) =>
    isAddressEqual(job.evaluator, e.evaluator),
  );
  return listed?.index ?? null;
}

/** The certificate's page on BaseScan. */
export function certificateUrl(tokenId: bigint): string {
  return `https://basescan.org/nft/${WORK_CERTIFICATE}/${tokenId.toString()}`;
}
