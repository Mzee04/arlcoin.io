import assert from "node:assert/strict";
import { createServer } from "node:net";
import type { AddressInfo } from "node:net";
import { describe, it } from "node:test";

import { pinnedGet } from "../src/net.ts";

describe("pinnedGet", () => {
  it("connects to the address it is given, never to a fresh lookup of the host", async () => {
    // The host name cannot resolve, so a connection that reaches the local server can only come
    // from the pinned address (security report 2026-12-19).
    let connected = false;
    const server = createServer((socket) => {
      connected = true;
      socket.destroy();
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const { port } = server.address() as AddressInfo;
    try {
      await assert.rejects(
        pinnedGet(new URL(`https://pinned-host.invalid:${String(port)}/f`), "127.0.0.1", {
          signal: AbortSignal.timeout(5_000),
        }),
      );
      assert.equal(connected, true);
    } finally {
      server.close();
    }
  });
});
