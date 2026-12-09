// Lets the CSP forbid inline scripts and styles ('unsafe-inline') except the
// ones the build wrote. After the build (and after astro-compress, so it must
// come last in `integrations`), every HTML page gets, right after <meta charset>,
//   <meta http-equiv="Content-Security-Policy"
//     content="script-src 'self' 'sha256-…' …; style-src 'self' 'sha256-…' …">
// with the hash of each inline <script> and <style> in that page exactly as
// shipped. The browser enforces it together with the header's CSP
// (public/_headers), so a script or style injected into a page (XSS) has no
// matching hash and is ignored.
//
// JSON data blocks (application/ld+json) are not scripts and are skipped.
// Not allowed at all, as they can't be hashed: inline event handlers
// (onclick="…") and style="…" attributes in the HTML. Use addEventListener and
// classes; scripts may still set element.style (the CSSOM is not restricted).

import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
const STYLE = /<style\b[^>]*>([\s\S]*?)<\/style>/gi;
const DATA_TYPE = /\btype=["']?application\/(ld\+)?json/i;

const hash = (body) =>
  `'sha256-${createHash("sha256").update(body, "utf8").digest("base64")}'`;

/** The script-src of a page: 'self' plus the hash of each inline script. */
export function scriptSrc(html) {
  const hashes = new Set();
  for (const [, attributes, body] of html.matchAll(SCRIPT)) {
    if (/\bsrc=/i.test(attributes) || DATA_TYPE.test(attributes)) continue;
    hashes.add(hash(body));
  }
  return ["script-src 'self'", ...hashes].join(" ");
}

/** The style-src of a page: 'self' plus the hash of each <style> block. */
export function styleSrc(html) {
  const hashes = new Set(
    [...html.matchAll(STYLE)].map(([, body]) => hash(body)),
  );
  return ["style-src 'self'", ...hashes].join(" ");
}

/** The page with its CSP <meta> added (or replaced), before any script. */
export function addCspMeta(html) {
  const meta = `<meta http-equiv="Content-Security-Policy" content="${scriptSrc(html)}; ${styleSrc(html)}">`;
  const withoutOld = html.replace(
    /<meta http-equiv="Content-Security-Policy"[^>]*>/i,
    "",
  );
  const charset = withoutOld.match(/<meta charset=[^>]*>/i);
  if (charset) return withoutOld.replace(charset[0], charset[0] + meta);
  return withoutOld.replace(/<head(\s[^>]*)?>/i, (head) => head + meta);
}

async function* htmlFiles(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* htmlFiles(path);
    else if (entry.name.endsWith(".html")) yield path;
  }
}

export default function inlineCsp() {
  return {
    name: "inline-csp",
    hooks: {
      "astro:build:done": async ({ dir, logger }) => {
        let pages = 0;
        for await (const file of htmlFiles(fileURLToPath(dir))) {
          const html = await readFile(file, "utf8");
          if (!/<head[\s>]/i.test(html)) continue;
          await writeFile(file, addCspMeta(html));
          pages++;
        }
        logger.info(`CSP script and style hashes added to ${pages} pages`);
      },
    },
  };
}
