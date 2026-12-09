import { describe, expect, it } from "vitest";

import {
  isTokenFresh,
  jwtExpiresAt,
  loginUrl,
  safeRedirectPath,
} from "@utils/auth";

const ORIGIN = "https://burnbook.zh0nb.com";

const jwt = (payload: object) =>
  [
    "eyJhbGciOiJIUzI1NiJ9",
    btoa(JSON.stringify(payload))
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, ""),
    "signature",
  ].join(".");

describe("loginUrl", () => {
  it("encodes the page to come back to", () => {
    expect(loginUrl("/recipes/tom-kha/edit")).toBe(
      "/login?next=%2Frecipes%2Ftom-kha%2Fedit",
    );
  });
});

describe("safeRedirectPath", () => {
  it("accepts pages of this site", () => {
    expect(safeRedirectPath("/recipes/tom-kha/edit", ORIGIN)).toBe(
      "/recipes/tom-kha/edit",
    );
    expect(safeRedirectPath("/recipes/new?x=1#a", ORIGIN)).toBe(
      "/recipes/new?x=1#a",
    );
  });

  it("falls back when there is nothing to go back to", () => {
    expect(safeRedirectPath(null, ORIGIN)).toBe("/recipes/new");
    expect(safeRedirectPath("", ORIGIN)).toBe("/recipes/new");
    expect(safeRedirectPath("/login", ORIGIN)).toBe("/recipes/new");
  });

  it("refuses other sites", () => {
    for (const next of [
      "https://evil.example/x",
      "//evil.example/x",
      "/\\evil.example/x",
      "/.//evil.example/x",
      "/a/..//evil.example",
      "/\t/evil.example",
      "javascript:alert(1)",
      "recipes/new",
    ]) {
      expect(safeRedirectPath(next, ORIGIN)).toBe("/recipes/new");
    }
  });
});

describe("jwtExpiresAt / isTokenFresh", () => {
  const now = 1_800_000_000_000;

  it("reads the exp claim", () => {
    expect(jwtExpiresAt(jwt({ exp: 1_800_000_600 }))).toBe(1_800_000_600_000);
  });

  it("is null for unreadable tokens", () => {
    expect(jwtExpiresAt("")).toBeNull();
    expect(jwtExpiresAt("not-a-jwt")).toBeNull();
    expect(jwtExpiresAt("a.%%%.c")).toBeNull();
    expect(jwtExpiresAt(jwt({ sub: 1 }))).toBeNull();
  });

  it("is fresh only with time to spare", () => {
    expect(isTokenFresh(jwt({ exp: now / 1000 + 600 }), now)).toBe(true);
    expect(isTokenFresh(jwt({ exp: now / 1000 + 10 }), now)).toBe(false);
    expect(isTokenFresh(jwt({ exp: now / 1000 - 600 }), now)).toBe(false);
    expect(isTokenFresh("", now)).toBe(false);
  });
});
