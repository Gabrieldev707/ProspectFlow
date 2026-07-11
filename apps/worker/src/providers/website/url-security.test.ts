import { describe, expect, it } from "vitest";
import {
  UnsafeUrlError,
  isPrivateAddress,
  sanitizeUrl
} from "./url-security.js";

describe("sanitizeUrl", () => {
  it("aceita URLs http e https públicas", () => {
    expect(sanitizeUrl("https://example.com").href).toBe("https://example.com/");
    expect(sanitizeUrl("http://example.com/page").href).toBe("http://example.com/page");
  });

  it("adiciona https quando o protocolo está ausente", () => {
    expect(sanitizeUrl("example.com").href).toBe("https://example.com/");
  });

  it("bloqueia protocolos não-http", () => {
    expect(() => sanitizeUrl("file:///etc/passwd")).toThrow(UnsafeUrlError);
    expect(() => sanitizeUrl("ftp://example.com")).toThrow(UnsafeUrlError);
    expect(() => sanitizeUrl("gopher://example.com")).toThrow(UnsafeUrlError);
  });

  it("bloqueia localhost e 0.0.0.0", () => {
    expect(() => sanitizeUrl("http://localhost:3000")).toThrow(UnsafeUrlError);
    expect(() => sanitizeUrl("http://0.0.0.0")).toThrow(UnsafeUrlError);
  });

  it("bloqueia IPs privados diretos", () => {
    expect(() => sanitizeUrl("http://127.0.0.1")).toThrow(UnsafeUrlError);
    expect(() => sanitizeUrl("http://10.1.2.3")).toThrow(UnsafeUrlError);
    expect(() => sanitizeUrl("http://172.16.0.1")).toThrow(UnsafeUrlError);
    expect(() => sanitizeUrl("http://192.168.1.1")).toThrow(UnsafeUrlError);
    expect(() => sanitizeUrl("http://169.254.169.254")).toThrow(UnsafeUrlError);
    expect(() => sanitizeUrl("http://[::1]")).toThrow(UnsafeUrlError);
  });

  it("remove credenciais embutidas", () => {
    const url = sanitizeUrl("https://user:pass@example.com");
    expect(url.username).toBe("");
    expect(url.password).toBe("");
  });

  it("rejeita strings que não são URL", () => {
    expect(() => sanitizeUrl("ht tp://????")).toThrow(UnsafeUrlError);
  });
});

describe("isPrivateAddress", () => {
  it.each([
    "127.0.0.1",
    "127.255.255.255",
    "10.0.0.1",
    "172.16.0.1",
    "172.31.255.255",
    "192.168.0.1",
    "169.254.169.254",
    "0.0.0.0",
    "100.64.0.1",
    "224.0.0.1"
  ])("considera %s privado/reservado", (address) => {
    expect(isPrivateAddress(address)).toBe(true);
  });

  it.each(["8.8.8.8", "1.1.1.1", "142.250.190.46", "172.32.0.1", "100.128.0.1"])(
    "considera %s público",
    (address) => {
      expect(isPrivateAddress(address)).toBe(false);
    }
  );

  it("bloqueia IPv6 loopback, ULA e link-local", () => {
    expect(isPrivateAddress("::1")).toBe(true);
    expect(isPrivateAddress("fc00::1")).toBe(true);
    expect(isPrivateAddress("fd12:3456::1")).toBe(true);
    expect(isPrivateAddress("fe80::1")).toBe(true);
  });

  it("bloqueia IPv4 privado mapeado em IPv6", () => {
    expect(isPrivateAddress("::ffff:127.0.0.1")).toBe(true);
    expect(isPrivateAddress("::ffff:192.168.0.1")).toBe(true);
  });

  it("bloqueia IPv4 mapeado em IPv6 na forma hexadecimal", () => {
    // ::ffff:7f00:1 === ::ffff:127.0.0.1
    expect(isPrivateAddress("::ffff:7f00:1")).toBe(true);
    // ::ffff:a9fe:a9fe === ::ffff:169.254.169.254 (metadata da cloud)
    expect(isPrivateAddress("::ffff:a9fe:a9fe")).toBe(true);
    // ::ffff:808:808 === 8.8.8.8 — público
    expect(isPrivateAddress("::ffff:808:808")).toBe(false);
  });

  it("permite IPv6 público", () => {
    expect(isPrivateAddress("2606:4700:4700::1111")).toBe(false);
    expect(isPrivateAddress("2001:4860:4860::8888")).toBe(false);
  });

  it("normaliza formas numéricas de IPv4 via WHATWG URL", () => {
    // new URL normaliza 2130706433 -> 127.0.0.1; o sanitizeUrl deve bloquear.
    expect(() => sanitizeUrl("http://2130706433/")).toThrow(UnsafeUrlError);
    expect(() => sanitizeUrl("http://0x7f000001/")).toThrow(UnsafeUrlError);
  });
});
