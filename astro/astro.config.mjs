import Compress from "astro-compress";
import { defineConfig } from "astro/config";
import icon from "astro-icon";
import tailwindcss from "@tailwindcss/vite";
import fs from "node:fs";
import path from "path";
import sitemap from "@astrojs/sitemap";
import solidJs from "@astrojs/solid-js";

import inlineCsp from "./integrations/inline-csp.mjs";

const SITE = "https://burnbook.zh0nb.com";

// Last-modified date of each recipe page, from the `updated` frontmatter field
// (the sitemap integration cannot use astro:content)
const RECIPES_DIR = "./src/content/recipes";
const recipeUpdated = new Map(
  fs
    .readdirSync(RECIPES_DIR)
    .filter((file) => file.endsWith(".md") && !file.startsWith("_"))
    .map((file) => {
      const text = fs.readFileSync(path.join(RECIPES_DIR, file), "utf8");
      const updated = text.match(/^updated:\s*['"]?([^'"\n]+)['"]?\s*$/m)?.[1];
      return [
        file.replace(/\.md$/, ""),
        updated ? new Date(updated) : undefined,
      ];
    })
    .filter(([, date]) => date && !Number.isNaN(date.getTime())),
);
const latestRecipeUpdate = new Date(
  Math.max(...[...recipeUpdated.values()].map((date) => date.getTime())),
);

export default defineConfig({
  site: SITE,
  devToolbar: {
    enabled: false,
  },

  integrations: [
    icon(),
    solidJs(),
    Compress({
      Image: false, // 👈 Tell it to stop processing raster images
      SVG: false, // 👈 Tell it to stop processing vector SVGs
    }),
    sitemap({
      filter: (page) => {
        // Normalize the page URL to a pathname
        const pathname = new URL(page, SITE).pathname;

        // Exclude login page(s)
        if (pathname === "/login" || pathname === "/login/") return false;

        // The planner and the week menu only show what this browser saved
        if (["/plan", "/plan/", "/semana", "/semana/"].includes(pathname))
          return false;

        // Exclude all /recipes/*/edit pages and the new-recipe form
        if (pathname.startsWith("/recipes/") && pathname.includes("/edit"))
          return false;
        if (pathname === "/recipes/new" || pathname === "/recipes/new/")
          return false;

        // Include everything else
        return true;
      },
      serialize(item) {
        const pathname = new URL(item.url).pathname;
        const slug = pathname.match(/^\/recipes\/([^/]+)\/?$/)?.[1];
        if (slug && recipeUpdated.has(slug)) {
          item.lastmod = recipeUpdated.get(slug).toISOString();
        } else if (pathname === "/") {
          // The home page lists every recipe
          item.lastmod = latestRecipeUpdate.toISOString();
        }
        return item;
      },
      i18n: {
        defaultLocale: "es", // All urls that don't contain `en` after `https://domain/` will be treated as default locale, i.e. `es`
        locales: {
          es: "es-ES", // The `defaultLocale` value must present in `locales` keys
        },
      },
    }),
    // Last: hashes the inline scripts and styles of the final (compressed) HTML
    inlineCsp(),
  ],

  vite: {
    build: {
      // ⚡ Force disable sourcemaps to save RAM and speed up GitHub Actions
      sourcemap: false,
      assetsInlineLimit: 10240,
    },
    plugins: [
      // Tailwind v4 is configured in CSS (@theme in src/styles/global.css)
      tailwindcss(),
    ],
    resolve: {
      alias: {
        "@styles": path.resolve("./src/styles"), // adjust path to your styles folder
      },
    },
  },
});
