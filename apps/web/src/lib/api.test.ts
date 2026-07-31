import { describe, expect, it } from "vitest";
import { isAccessTokenStale, shouldSkipTokenRefresh } from "./api.js";

describe("shouldSkipTokenRefresh", () => {
  it("allows /auth/me to refresh an expired access token", () => {
    expect(shouldSkipTokenRefresh("/auth/me")).toBe(false);
  });

  it.each(["/auth/login", "/auth/register", "/auth/refresh", "/auth/logout"])(
    "does not recurse on %s",
    (route) => expect(shouldSkipTokenRefresh(route)).toBe(true)
  );
});

describe("isAccessTokenStale", () => {
  const tokenWithExpiry = (exp: number) => {
    const payload = btoa(JSON.stringify({ exp }))
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");
    return `header.${payload}.signature`;
  };

  it("refreshes before an access token expires", () => {
    expect(isAccessTokenStale(tokenWithExpiry(1_030), 1_000_000, 30_000)).toBe(true);
  });

  it("keeps a token that is valid beyond the safety window", () => {
    expect(isAccessTokenStale(tokenWithExpiry(1_031), 1_000_000, 30_000)).toBe(false);
  });

  it("does not assume opaque tokens are expired", () => {
    expect(isAccessTokenStale("opaque-token", 1_000_000)).toBe(false);
  });
});
