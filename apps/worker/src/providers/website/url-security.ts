import dns from "node:dns/promises";
import net from "node:net";

/**
 * URL sanitization and SSRF protection for the WebsiteAnalyzer
 * (spec section 22). The analyzer must never reach localhost, private
 * ranges, link-local addresses or cloud metadata endpoints.
 */

export class UnsafeUrlError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UnsafeUrlError";
  }
}

const BLOCKED_HOSTNAMES = new Set(["localhost", "0.0.0.0", "metadata.google.internal"]);

/** Returns a normalized, validated http(s) URL or throws UnsafeUrlError. */
export function sanitizeUrl(rawUrl: string): URL {
  let url: URL;
  try {
    const withProtocol = /^[a-z][a-z0-9+.-]*:\/\//i.test(rawUrl.trim())
      ? rawUrl.trim()
      : `https://${rawUrl.trim()}`;
    url = new URL(withProtocol);
  } catch {
    throw new UnsafeUrlError(`URL inválida: ${rawUrl}`);
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new UnsafeUrlError(`Protocolo não permitido: ${url.protocol}`);
  }

  // Strip embedded credentials — they are never legitimate here.
  url.username = "";
  url.password = "";

  // URL.hostname keeps brackets on IPv6 literals ("[::1]") — strip them.
  const hostname = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");

  if (BLOCKED_HOSTNAMES.has(hostname)) {
    throw new UnsafeUrlError(`Host bloqueado: ${hostname}`);
  }

  if (net.isIP(hostname) !== 0 && isPrivateAddress(hostname)) {
    throw new UnsafeUrlError(`Endereço IP privado bloqueado: ${hostname}`);
  }

  return url;
}

/** True when the address falls in any private / reserved / metadata range. */
export function isPrivateAddress(address: string): boolean {
  const version = net.isIP(address);

  if (version === 4) {
    return isPrivateIPv4(address);
  }

  if (version === 6) {
    const groups = expandIpv6(address.toLowerCase());
    if (!groups) return true; // unparseable literal — treat as unsafe

    const [g0, g1, g2, g3, g4, g5, g6, g7] = groups;

    // IPv4-mapped ::ffff:a.b.c.d in ANY textual form (decimal or hex tail,
    // e.g. ::ffff:7f00:1 === ::ffff:127.0.0.1)
    if (g0 === 0 && g1 === 0 && g2 === 0 && g3 === 0 && g4 === 0 && g5 === 0xffff) {
      return isPrivateIPv4(
        `${g6 >> 8}.${g6 & 0xff}.${g7 >> 8}.${g7 & 0xff}`
      );
    }

    // Loopback ::1 and unspecified ::
    if (g0 === 0 && g1 === 0 && g2 === 0 && g3 === 0 && g4 === 0 && g5 === 0 && g6 === 0 && g7 <= 1) {
      return true;
    }

    if ((g0 & 0xfe00) === 0xfc00) return true; // unique-local fc00::/7
    if ((g0 & 0xffc0) === 0xfe80) return true; // link-local fe80::/10
    return false;
  }

  return false;
}

/**
 * Expands an IPv6 literal into its 8 16-bit groups, handling "::"
 * compression, embedded IPv4 tails and zone ids. Returns null when the
 * literal cannot be parsed.
 */
function expandIpv6(address: string): [number, number, number, number, number, number, number, number] | null {
  const withoutZone = address.split("%")[0] ?? address;
  const halves = withoutZone.split("::");
  if (halves.length > 2) return null;

  const parseHalf = (half: string): number[] | null => {
    if (half === "") return [];
    const groups: number[] = [];
    for (const part of half.split(":")) {
      if (part.includes(".")) {
        // Embedded IPv4 tail expands to two groups
        const octets = part.split(".").map(Number);
        if (
          octets.length !== 4 ||
          octets.some((octet) => !Number.isInteger(octet) || octet < 0 || octet > 255)
        ) {
          return null;
        }
        const [a, b, c, d] = octets as [number, number, number, number];
        groups.push((a << 8) | b, (c << 8) | d);
        continue;
      }
      if (!/^[0-9a-f]{1,4}$/.test(part)) return null;
      groups.push(parseInt(part, 16));
    }
    return groups;
  };

  const head = parseHalf(halves[0] ?? "");
  const tail = halves.length === 2 ? parseHalf(halves[1] ?? "") : [];
  if (head === null || tail === null) return null;

  let full: number[];
  if (halves.length === 2) {
    const fill = 8 - head.length - tail.length;
    if (fill < 1) return null;
    full = [...head, ...new Array<number>(fill).fill(0), ...tail];
  } else {
    full = head;
  }

  return full.length === 8
    ? (full as [number, number, number, number, number, number, number, number])
    : null;
}

function isPrivateIPv4(address: string): boolean {
  const parts = address.split(".").map(Number);
  if (parts.length !== 4 || parts.some((part) => Number.isNaN(part))) {
    return true; // malformed — treat as unsafe
  }
  const [a, b] = parts as [number, number, number, number];

  if (a === 127) return true; // loopback
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 169 && b === 254) return true; // link-local + cloud metadata (169.254.169.254)
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
  if (a >= 224) return true; // multicast + reserved
  return false;
}

/**
 * Resolves the hostname and rejects when ANY resolved address is private.
 * Called immediately before each fetch (including every redirect hop).
 */
export async function assertPublicHost(url: URL): Promise<void> {
  const hostname = url.hostname.replace(/^\[|\]$/g, "");

  if (net.isIP(hostname) !== 0) {
    if (isPrivateAddress(hostname)) {
      throw new UnsafeUrlError(`Endereço IP privado bloqueado: ${hostname}`);
    }
    return;
  }

  let addresses: { address: string }[];
  try {
    addresses = await dns.lookup(hostname, { all: true, verbatim: true });
  } catch {
    throw new UnsafeUrlError(`Não foi possível resolver o host: ${hostname}`);
  }

  if (addresses.length === 0) {
    throw new UnsafeUrlError(`Host sem endereços: ${hostname}`);
  }

  for (const { address } of addresses) {
    if (isPrivateAddress(address)) {
      throw new UnsafeUrlError(
        `Host ${hostname} resolve para endereço privado (${address})`
      );
    }
  }
}

type LookupCallback = (
  err: NodeJS.ErrnoException | null,
  address: string | { address: string; family: number }[],
  family?: number
) => void;

/**
 * DNS lookup handed to the HTTP agent so the SAME resolution used for the
 * actual socket is validated — closing the assertPublicHost/fetch TOCTOU
 * window exploited by DNS rebinding. Every address is checked; if any is
 * private the connection is refused.
 */
export function safeLookup(
  hostname: string,
  options: { all?: boolean },
  callback: LookupCallback
): void {
  dns
    .lookup(hostname, { all: true, verbatim: true })
    .then((addresses) => {
      if (addresses.length === 0) {
        callback(new UnsafeUrlError(`Host sem endereços: ${hostname}`), "");
        return;
      }
      const unsafe = addresses.find(({ address }) => isPrivateAddress(address));
      if (unsafe) {
        callback(
          new UnsafeUrlError(
            `Host ${hostname} resolve para endereço privado (${unsafe.address})`
          ),
          ""
        );
        return;
      }
      if (options.all) {
        callback(null, addresses);
        return;
      }
      const first = addresses[0];
      if (!first) {
        callback(new UnsafeUrlError(`Host sem endereços: ${hostname}`), "");
        return;
      }
      callback(null, first.address, first.family);
    })
    .catch(() => {
      callback(new UnsafeUrlError(`Não foi possível resolver o host: ${hostname}`), "");
    });
}
