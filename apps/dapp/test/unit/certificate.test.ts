import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  CERTIFIED_ESCROWS,
  WORK_CERTIFICATE,
  certifiableIndex,
  certificateTokenId,
  certificateUrl,
} from "../../lib/certificate.ts";

const OTHER = "0x15d34AAf54267DB7D7c367839AAf71A00a2C6A65";

describe("work certificate", () => {
  it("matches the deployed certificate's escrow pairs (docs/mainnet-services.md)", () => {
    assert.equal(WORK_CERTIFICATE, "0xeB82d0E796D9882eBf2db133D3Bc9352560F861a");
    assert.deepEqual(CERTIFIED_ESCROWS.ARL, [
      { index: 0n, evaluator: "0x752B276908cBAd2646144d5363Af89690682Fc29" },
      { index: 2n, evaluator: "0xa1EC6b1b64C406D978761CfFCE6cafbBE1D2410E" },
      { index: 4n, evaluator: "0xb4e5957Db8A5718c5ed30249570dB11CD7A3d6b0" },
    ]);
    assert.deepEqual(CERTIFIED_ESCROWS.USDC, [
      { index: 1n, evaluator: "0x5341Eb853d864B4E9968C855CCcB778a7B1EB0B3" },
      { index: 3n, evaluator: "0x21AC269d680E300986C1CfD9934F8F6aD436f055" },
      { index: 5n, evaluator: "0xE139D5822Ef69be67427b0AA60C1572f3A0a909b" },
    ]);
  });

  it("computes the token id as tokenIdOf does", () => {
    assert.equal(certificateTokenId(0n, 7n), 7n);
    assert.equal(certificateTokenId(1n, 2n), (1n << 128n) | 2n);
  });

  it("certifies only a completed job decided by one of the escrow's verified evaluators", () => {
    const arl9 = "0x752B276908cBAd2646144d5363Af89690682Fc29";
    const arl10 = "0xa1EC6b1b64C406D978761CfFCE6cafbBE1D2410E";
    const usdc9 = "0x5341Eb853d864B4E9968C855CCcB778a7B1EB0B3";
    const usdc10 = "0x21AC269d680E300986C1CfD9934F8F6aD436f055";
    const job = (evaluator: string, token: "ARL" | "USDC" | undefined, status = "Completed") =>
      certifiableIndex({ status, evaluator, token } as Parameters<typeof certifiableIndex>[0]);
    assert.equal(job(arl9, "ARL"), 0n);
    assert.equal(job(arl9, undefined), 0n);
    assert.equal(job(arl10, "ARL"), 2n);
    assert.equal(job(usdc9, "USDC"), 1n);
    assert.equal(job(usdc10, "USDC"), 3n);
    assert.equal(job(usdc10, "ARL"), null);
    assert.equal(job(OTHER, "ARL"), null);
    assert.equal(job(arl10, "ARL", "Expired"), null);
    assert.equal(job(arl10, "ARL", "Submitted"), null);
  });

  it("links to the token on BaseScan", () => {
    assert.equal(
      certificateUrl(5n),
      "https://basescan.org/nft/0xeB82d0E796D9882eBf2db133D3Bc9352560F861a/5",
    );
  });
});
