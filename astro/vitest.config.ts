/// <reference types="vitest/config" />
// Astro's Vite config, so tests resolve the same aliases as the site.
// `pnpm test` runs in production mode to load .env.production (CDN, default image).
import { getViteConfig } from "astro/config";

export default getViteConfig({
  test: {
    include: ["src/**/*.test.ts", "integrations/**/*.test.ts"],
  },
});
