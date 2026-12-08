// FOR CLAUDE (AI assistant) — not part of the site. See README.md here.
// usage: node serve.mjs <distDir> <port>
//   Serves a static Astro build like Cloudflare Pages does: /path/ -> path/index.html,
//   404.html for anything missing, and the headers from dist/_headers ("/*" block).
//   CSP_ENFORCE=1 turns Content-Security-Policy-Report-Only into an enforced
//   policy, so violations show up as console errors in checks.
import { createServer } from "node:http";
import { readFileSync, statSync } from "node:fs";
import { extname, join, normalize } from "node:path";

const [root, port = "8297"] = process.argv.slice(2);
const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript",
  ".css": "text/css", ".json": "application/json", ".xml": "application/xml",
  ".txt": "text/plain; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png",
  ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".avif": "image/avif",
  ".ico": "image/x-icon", ".woff2": "font/woff2",
};

// Headers of the "/*" block in _headers (the only block this site uses)
const headers = {};
try {
  let inBlock = false;
  for (const line of readFileSync(join(root, "_headers"), "utf8").split("\n")) {
    if (!line.trim() || line.trim().startsWith("#")) continue;
    if (!/^\s/.test(line)) { inBlock = line.trim() === "/*"; continue; }
    if (!inBlock) continue;
    const i = line.indexOf(":");
    let name = line.slice(0, i).trim();
    const value = line.slice(i + 1).trim();
    if (process.env.CSP_ENFORCE && name === "Content-Security-Policy-Report-Only") name = "Content-Security-Policy";
    // Two CSP headers both apply; join them as one header with ", "
    headers[name] = headers[name] ? `${headers[name]}, ${value}` : value;
  }
} catch {}

const file = (path) => {
  try { return statSync(path).isFile() ? path : null; } catch { return null; }
};

createServer((req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^(\.\.[/\\])+/, "");
  const found = file(join(root, path)) || file(join(root, path, "index.html")) || file(join(root, `${path}.html`));
  const target = found || join(root, "404.html");
  res.writeHead(found ? 200 : 404, { ...headers, "Content-Type": TYPES[extname(target)] || "application/octet-stream" });
  res.end(readFileSync(target));
}).listen(Number(port), "0.0.0.0");
