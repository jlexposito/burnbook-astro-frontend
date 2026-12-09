import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";

import {
  addCspMeta,
  scriptSrc,
  styleSrc,
} from "../../integrations/inline-csp.mjs";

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

describe("styleSrc", () => {
  it("hashes each <style> block once", () => {
    const html =
      "<style>a{color:red}</style><style media=print>b{}</style><style>a{color:red}</style>";
    expect(styleSrc(html)).toBe(
      `style-src 'self' ${hash("a{color:red}")} ${hash("b{}")}`,
    );
  });

  it("is only 'self' without <style> blocks", () => {
    expect(styleSrc("<p>hola</p>")).toBe("style-src 'self'");
  });
});

describe("addCspMeta", () => {
  it("goes right after <meta charset>, before any script", () => {
    const html =
      "<html><head><meta charset=UTF-8><script>a()</script></head></html>";
    expect(addCspMeta(html)).toBe(
      `<html><head><meta charset=UTF-8><meta http-equiv="Content-Security-Policy" content="script-src 'self' ${hash("a()")}; style-src 'self'"><script>a()</script></head></html>`,
    );
  });

  it("replaces an older one instead of adding a second", () => {
    const once = addCspMeta("<head><meta charset=UTF-8><script>a()</script>");
    expect(addCspMeta(once)).toBe(once);
  });
});
