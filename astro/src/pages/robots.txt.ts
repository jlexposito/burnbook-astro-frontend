// https://docs.astro.build/en/guides/integrations-guide/sitemap/#usage
import type { APIRoute } from "astro";

// Login and editing pages are kept out of search results with a
// `noindex` meta tag (BaseLayout's `noindex` prop) rather than Disallow:
// crawlers must be able to fetch a page to see its noindex.
const robotsTxt = `
User-agent: *
Allow: /

Sitemap: ${new URL("sitemap-index.xml", import.meta.env.SITE).href}`.trim();

export const GET: APIRoute = () => {
  return new Response(robotsTxt, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
    },
  });
};
