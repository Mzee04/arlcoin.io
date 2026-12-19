// Which addresses a validator may fetch from: never its own machine or network. A URL in a job
// is chosen by the job's client, so every host it names, and every host a redirect leads to, is
// resolved and refused when any of its addresses is private, loopback or link-local.

import { lookup } from "node:dns/promises";
import { request } from "node:https";
import { isIP } from "node:net";
import { Readable } from "node:stream";

const PRIVATE_V4 = [
  /^0\./,
  /^10\./,
  /^127\./,
  /^169\.254\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
  /^192\.168\./,
  /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./,
];

export function privateAddress(ip: string): boolean {
  if (isIP(ip) === 4) return PRIVATE_V4.some((r) => r.test(ip));
  const v6 = ip.toLowerCase();
  return (
    v6 === "::1" ||
    v6 === "::" ||
    v6.startsWith("fc") ||
    v6.startsWith("fd") ||
    v6.startsWith("fe80") ||
    v6.startsWith("::ffff:")
  );
}

/** The host's addresses when it resolves, and only to public ones; otherwise null. */
export async function publicAddresses(hostname: string): Promise<string[] | null> {
  const host = hostname.replace(/^\[|\]$/g, "");
  let addresses: string[];
  try {
    addresses = isIP(host) ? [host] : (await lookup(host, { all: true })).map((a) => a.address);
  } catch {
    return null;
  }
  return addresses.length > 0 && !addresses.some(privateAddress) ? addresses : null;
}

/** True when the host resolves, and only to public addresses. */
export async function publicHost(hostname: string): Promise<boolean> {
  return (await publicAddresses(hostname)) !== null;
}

/**
 * GET `url` over https without following redirects, connected to `address` only: a public address
 * of the URL's host that the caller has just checked. Resolving the host again for the connection
 * would let a name server answer the check with a public address and the connection with a private
 * one (security report 2026-12-19). TLS still verifies the certificate for the URL's host name.
 */
export function pinnedGet(
  url: URL,
  address: string,
  init: { signal?: AbortSignal; headers?: Record<string, string> } = {},
): Promise<Response> {
  const family = isIP(address) === 6 ? 6 : 4;
  return new Promise((resolve, reject) => {
    const req = request(
      url,
      {
        method: "GET",
        ...(init.headers ? { headers: init.headers } : {}),
        ...(init.signal ? { signal: init.signal } : {}),
        lookup: ((
          _host: string,
          options: { all?: boolean },
          callback: (
            err: Error | null,
            address: string | { address: string; family: number }[],
            family?: number,
          ) => void,
        ) => {
          if (options.all === true) callback(null, [{ address, family }]);
          else callback(null, address, family);
        }) as never,
      },
      (res) => {
        const headers = new Headers();
        for (const [name, value] of Object.entries(res.headers)) {
          if (value === undefined) continue;
          for (const one of Array.isArray(value) ? value : [value]) headers.append(name, one);
        }
        const status = res.statusCode ?? 502;
        const empty = status === 204 || status === 205 || status === 304;
        if (empty) res.resume();
        resolve(
          new Response(empty ? null : (Readable.toWeb(res) as ReadableStream<Uint8Array>), {
            status,
            headers,
          }),
        );
      },
    );
    req.on("error", reject);
    req.end();
  });
}
