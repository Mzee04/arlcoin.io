import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { FacilitatorClient } from "@x402/core/server";

import { createIncentivApp, incentivRoutes, INCENTIV_ROUTE } from "./seller.ts";

const PAY_TO = "0x000000000000000000000000000000000000dEaD";
const USDC = "0x16e43840d8D79896A389a3De85aB0B0210C05685";

/** A facilitator that supports Incentiv's two schemes and never settles anything. */
const facilitator = {
  getSupported: () =>
    Promise.resolve({
      kinds: [
        { x402Version: 2, scheme: "incentiv-eoa-tx", network: "eip155:24101" },
        { x402Version: 2, scheme: "incentiv-userop", network: "eip155:24101" },
      ],
      extensions: [],
      signers: {},
    }),
  verify: () => Promise.reject(new Error("not in this test")),
  settle: () => Promise.reject(new Error("not in this test")),
} as unknown as FacilitatorClient;

function decode(header: string | null): Record<string, unknown> {
  assert.ok(header, "PAYMENT-REQUIRED header");
  return JSON.parse(Buffer.from(header, "base64").toString("utf8")) as Record<string, unknown>;
}

describe("ARL's agent check on Incentiv", () => {
  it("asks for USDC on Incentiv Mainnet with both schemes before it answers", async () => {
    let upstream = 0;
    const app = createIncentivApp({
      payTo: PAY_TO,
      facilitator,
      fetch: () => {
        upstream++;
        return Promise.resolve(new Response("{}"));
      },
    });
    const res = await app.request("https://arlcoin.io/api/x402-incentiv/agents/1221687");
    assert.equal(res.status, 402);
    assert.equal(upstream, 0, "nothing is read before payment");
    const required = decode(res.headers.get("PAYMENT-REQUIRED"));
    const accepts = required.accepts as Record<string, unknown>[];
    assert.deepEqual(
      accepts.map((a) => a.scheme),
      ["incentiv-eoa-tx", "incentiv-userop"],
    );
    for (const option of accepts) {
      assert.equal(option.network, "eip155:24101");
      assert.equal(String(option.payTo).toLowerCase(), PAY_TO.toLowerCase());
      assert.equal(String(option.asset).toLowerCase(), USDC.toLowerCase());
      // 0.01 USDC with 6 decimals.
      assert.equal(option.amount, "10000");
    }
  });

  it("takes its price from the caller", () => {
    const r = incentivRoutes({ payTo: PAY_TO, price: "$0.05" })[INCENTIV_ROUTE];
    assert.ok(r);
    assert.deepEqual(
      r.accepts.map((a) => a.price),
      ["$0.05", "$0.05"],
    );
  });
});
