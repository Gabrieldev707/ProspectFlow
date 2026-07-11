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
    const normalized = address.toLowerCase();

    // IPv4-mapped IPv6 (::ffff:127.0.0.1)
    const mappedMatch = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(normalized);
    if (mappedMatch && mappedMatch[1]) {
      return isPrivateIPv4(mappedMatch[1]);
    }

    if (normalized === "::1" || normalized === "::") return true;
    // Unique-local fc00::/7 and link-local fe80::/10
    if (/^f[cd]/.test(normalized)) return true;
    if (normalized.startsWith("fe8") || normalized.startsWith("fe9")) return true;
    if (normalized.startsWith("fea") || normalized.startsWith("feb")) return true;
    return false;
  }

  return false;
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
