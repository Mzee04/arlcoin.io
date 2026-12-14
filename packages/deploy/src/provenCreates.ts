// Security report 2026-12-13: the jobs, services and signal record tools took every contract
// address from the run file and only checked that code sat there, so an edited run file produced a
// "verified" record naming contracts the signer never deployed. Each CREATE is now proven: its
// address follows from the sender and nonce, and the chain's own receipt for that transaction
// names the same sender and the same new contract (as record.ts already did for the token).

import { getAddress, getContractAddress, type Hash, type PublicClient } from "viem";

export interface RunCreate {
  transactionType?: string;
  contractName?: string | null;
  contractAddress?: string;
  hash?: string | null;
  transaction?: { from?: string; nonce?: string | number };
}

export async function proveCreates(
  client: Pick<PublicClient, "getTransactionReceipt">,
  txs: readonly RunCreate[],
  check: (ok: boolean, what: string) => void,
): Promise<void> {
  for (const t of txs) {
    if (t.transactionType !== "CREATE") continue;
    const name = t.contractName ?? "contract";
    const from = t.transaction?.from;
    const nonce = t.transaction?.nonce;
    if (!from || nonce === undefined || !t.contractAddress || !t.hash) {
      check(false, `${name}: the run file names its sender, nonce, address and transaction`);
      continue;
    }
    const derived = getContractAddress({ from: getAddress(from), nonce: BigInt(nonce) });
    check(
      derived === getAddress(t.contractAddress),
      `${name} address ${derived} follows from sender and nonce ${BigInt(nonce).toString()}`,
    );
    try {
      const receipt = await client.getTransactionReceipt({ hash: t.hash as Hash });
      check(
        receipt.status === "success" &&
          getAddress(receipt.from) === getAddress(from) &&
          receipt.contractAddress !== null &&
          receipt.contractAddress !== undefined &&
          getAddress(receipt.contractAddress) === derived,
        `${name}: the chain's receipt for ${t.hash} created ${derived} from ${getAddress(from)}`,
      );
    } catch {
      check(false, `${name}: the chain has a receipt for ${t.hash}`);
    }
  }
}
