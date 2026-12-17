// Paid record checks: POST /api/v1/checks/order-proof and /api/v1/checks/handover run the same
// checks as the arl_check_order_proof and arl_check_handover tools, for production volume.
//
// Tariff (owner, 13 Dec 2026): one cent per verified record (an order or a shipment), paid in USDC
// (or ARL, when an ARL price is set) by a plain ERC-20 transfer to the fee recipient on Base
// Mainnet. The caller sends the transfer's hash as paymentTx; each transfer pays once. Without it
// the endpoint answers 402 with the amount due. Pilots and partners send their key in the
// x-arl-key header and pay nothing (owner: the first two partners and the first two pilots). With no recipient or price configured, the checks are free.
// The MCP tools and the demo stay free either way.

import type { Address, Hex } from "viem";

import { BASE_MAINNET_TASK_DEPLOYMENTS } from "../../protocol/src/index.ts";
import { checkHandover, HandoverInputError } from "./handoverProof.ts";
import { checkOrders, OrderProofInputError } from "./orderProof.ts";
import type { D1Like, TransferReader } from "./queue.ts";

export const PAID_CHECK_PATH = /^\/api\/v1\/checks\/(order-proof|handover)\/?$/;
/** One cent in USDC base units (6 decimals). */
export const USDC_CENT = 10_000n;
export const MAX_CHECK_BODY = 512 * 1024;

export type CheckKind = "order-proof" | "handover";

export interface CheckFee {
  readonly recipient: Address;
  /** USDC base units per record. */
  readonly usdcPerRecord: bigint;
  /** ARL base units per record; ARL is not accepted when unset. */
  readonly arlPerRecord?: bigint;
}

export interface PaidCheckStore {
  /** Records the payment; false when this transaction already paid for a check. */
  claim(tx: Hex, kind: CheckKind, records: number, at: number): Promise<boolean>;
}

export interface PaidCheckOptions {
  fee?: CheckFee;
  /** SHA-256 hex of the keys that check free (pilots, partners). */
  freeKeyHashes?: ReadonlySet<string>;
  readTransfers?: TransferReader;
  store?: PaidCheckStore;
  now?: () => number;
}

const BYTES32 = /^0x[0-9a-fA-F]{64}$/;

const reply = (status: number, body: unknown) =>
  new Response(
    JSON.stringify(body, (_k, v: unknown) => (typeof v === "bigint" ? v.toString() : v), 2),
    {
      status,
      headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
    },
  );

/** What a check of `records` records costs, as sent in a 402 answer and with each result. */
export function checkFeeTerms(fee: CheckFee, records: number) {
  const n = BigInt(records);
  const accepted = [
    {
      token: "USDC",
      address: BASE_MAINNET_TASK_DEPLOYMENTS.USDC.token,
      per_record: fee.usdcPerRecord.toString(),
      amount: (fee.usdcPerRecord * n).toString(),
    },
  ];
  if (fee.arlPerRecord) {
    accepted.push({
      token: "ARL",
      address: BASE_MAINNET_TASK_DEPLOYMENTS.ARL.token,
      per_record: fee.arlPerRecord.toString(),
      amount: (fee.arlPerRecord * n).toString(),
    });
  }
  return {
    chain: "base",
    chain_id: 8453,
    recipient: fee.recipient,
    records,
    accepted,
    how: "Transfer the amount to the recipient on Base Mainnet, then send the same request again with paymentTx set to the transaction hash. Each transfer pays for one check.",
  };
}

export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function paid(
  tx: Hex,
  fee: CheckFee,
  records: number,
  read: TransferReader,
): Promise<boolean> {
  const n = BigInt(records);
  const to = fee.recipient.toLowerCase();
  const usdc = BASE_MAINNET_TASK_DEPLOYMENTS.USDC.token.toLowerCase();
  const arl = BASE_MAINNET_TASK_DEPLOYMENTS.ARL.token.toLowerCase();
  const transfers = await read(tx);
  return transfers.some((t) => {
    if (t.to.toLowerCase() !== to) return false;
    const token = t.token.toLowerCase();
    if (token === usdc) return t.amount >= fee.usdcPerRecord * n;
    if (token === arl && fee.arlPerRecord) return t.amount >= fee.arlPerRecord * n;
    return false;
  });
}

export async function handlePaidCheck(
  request: Request,
  options: PaidCheckOptions = {},
): Promise<Response> {
  const match = PAID_CHECK_PATH.exec(new URL(request.url).pathname);
  if (!match) return reply(404, { error: "not found" });
  const kind = match[1] as CheckKind;
  if (request.method !== "POST") return reply(405, { error: "use POST" });

  const text = await request.text();
  if (text.length > MAX_CHECK_BODY) return reply(413, { error: "the request is too large" });
  let body: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(text);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) throw new Error();
    body = parsed as Record<string, unknown>;
  } catch {
    return reply(400, { error: "send a JSON object" });
  }

  // Run the check first: a malformed file is answered before anything is due.
  let result: { records?: unknown[]; orders?: unknown[] };
  try {
    result =
      kind === "order-proof"
        ? await checkOrders(body.registry, body.orders)
        : await checkHandover(body.registry, body.records, body.terms);
  } catch (e) {
    if (e instanceof OrderProofInputError || e instanceof HandoverInputError) {
      return reply(400, { error: e.message });
    }
    throw e;
  }
  const records = (kind === "order-proof" ? result.orders : result.records)?.length ?? 0;

  const fee = options.fee;
  if (!fee) return reply(200, { ...result, billing: { charged: false, reason: "free" } });

  const key = request.headers.get("x-arl-key");
  if (key && options.freeKeyHashes?.has(await sha256Hex(key))) {
    return reply(200, { ...result, billing: { charged: false, reason: "pilot key" } });
  }

  const tx = body.paymentTx;
  if (tx === undefined) {
    return reply(402, { error: "a fee is due", fee: checkFeeTerms(fee, records) });
  }
  if (typeof tx !== "string" || !BYTES32.test(tx)) {
    return reply(400, { error: "paymentTx must be a transaction hash (0x + 64 characters)" });
  }
  if (!options.readTransfers || !options.store) {
    return reply(503, { error: "payments cannot be checked right now" });
  }
  const hash = tx.toLowerCase() as Hex;
  if (!(await paid(hash, fee, records, options.readTransfers))) {
    return reply(402, {
      error: "the transaction does not pay the fee",
      fee: checkFeeTerms(fee, records),
    });
  }
  const now = options.now?.() ?? Math.floor(Date.now() / 1000);
  if (!(await options.store.claim(hash, kind, records, now))) {
    return reply(409, { error: "this payment was already used" });
  }
  return reply(200, { ...result, billing: { charged: true, records, payment_tx: hash } });
}

/** Reads the fee from the Pages variables; undefined (free) unless both are set. */
export function checkFeeFromEnv(env: Record<string, unknown>): CheckFee | undefined {
  const recipient = env.FEE_RECIPIENT;
  if (typeof recipient !== "string" || !/^0x[0-9a-fA-F]{40}$/.test(recipient)) return undefined;
  const amount = (v: unknown) =>
    typeof v === "string" && /^[0-9]{1,30}$/.test(v) && BigInt(v) > 0n ? BigInt(v) : undefined;
  const usdcPerRecord = amount(env.CHECK_FEE_USDC_PER_RECORD);
  if (!usdcPerRecord) return undefined;
  const arlPerRecord = amount(env.CHECK_FEE_ARL_PER_RECORD);
  return {
    recipient: recipient as Address,
    usdcPerRecord,
    ...(arlPerRecord ? { arlPerRecord } : {}),
  };
}

/** The pilot keys, as SHA-256 hex, from a comma-separated Pages variable. */
export function freeKeysFromEnv(value: unknown): Set<string> {
  if (typeof value !== "string") return new Set();
  return new Set(
    value
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter((s) => /^[0-9a-f]{64}$/.test(s)),
  );
}

export function d1PaidCheckStore(db: D1Like): PaidCheckStore {
  return {
    async claim(tx, kind, records, at) {
      const res = await db
        .prepare(
          "INSERT OR IGNORE INTO paid_checks (payment_tx, kind, records, paid_at) VALUES (?, ?, ?, ?)",
        )
        .bind(tx, kind, records, at)
        .run();
      return res.meta.changes > 0;
    },
  };
}

export function memoryPaidCheckStore(): PaidCheckStore {
  const used = new Set<string>();
  return {
    claim(tx) {
      if (used.has(tx)) return Promise.resolve(false);
      used.add(tx);
      return Promise.resolve(true);
    },
  };
}
