import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";

import { addCspMeta, scriptSrc } from "./inline-script-csp.mjs";

const hash = (body: string) =>
  `'sha256-${createHash("sha256").update(body, "utf8").digest("base64")}'`;

describe("scriptSrc", () => {
  it("hashes each inline script once, and nothing else", () => {
    const html = [
      "<script>a()</script>",
      "<script type=module>b()</script>",
      "<script>a()</script>",
      '<script type=module src="/_astro/x.js"></script>',
      '<script type="application/ld+json">{"@type":"Recipe"}</script>',
    ].join("");
    expect(scriptSrc(html)).toBe(
      `script-src 'self' ${hash("a()")} ${hash("b()")}`,
    );
  });

  it("is only 'self' without inline scripts", () => {
    expect(scriptSrc("<p>hola</p>")).toBe("script-src 'self'");
  });
});

describe("addCspMeta", () => {
  it("goes right after <meta charset>, before any script", () => {
    const html =
      "<html><head><meta charset=UTF-8><script>a()</script></head></html>";
    expect(addCspMeta(html)).toBe(
      `<html><head><meta charset=UTF-8><meta http-equiv="Content-Security-Policy" content="script-src 'self' ${hash("a()")}"><script>a()</script></head></html>`,
    );
  });

  it("replaces an older one instead of adding a second", () => {
    const once = addCspMeta("<head><meta charset=UTF-8><script>a()</script>");
    expect(addCspMeta(once)).toBe(once);
  });
});
