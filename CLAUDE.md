# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

**Burnbook** is a Spanish-locale (`es` / `es-ES`) Astro + SolidJS recipe collection app hosted at `https://burnbook.zh0nb.com`. It is used to save, organize, and browse personal recipes, modifications, and curated recipes from other sources while preserving original attribution.

## How content and deployment work

* **The site is a fully static build** (no SSR adapter). There is no server at runtime: no cookies, no response headers or status codes set from pages (`Astro.response.*` has no effect), no server-side auth.
* **The recipe API is the source of truth**, not the Markdown files. `scripts/import_recipes.py` fetches all recipes from the API and regenerates `astro/src/content/recipes/*.md`, deleting what was there first. Never hand-edit those Markdown files: the next import overwrites them.
* **CI** (`.github/workflows/update-content.yml`) runs on push to `master`, on a `repository_dispatch` of type `update_content` (sent when a recipe changes in the API), and manually. It imports recipes, commits them as "Automated Change: Update Recipes", builds, deploys `astro/dist` to Cloudflare Pages, and purges the Cloudflare cache.
* **Editing recipes** happens in the browser: `/login` gets a JWT from the API (`/token/`), stored in `localStorage` (`tokens`), and `RecipeForm` sends it as a Bearer header to the API. The static pages only show the change after CI rebuilds.
* The API (`*.fauno.nl`) and the site (`zh0nb.com`) are on different sites, so API cookies would be third-party: keep auth token-based.

## Repository Structure

* `astro/` — Astro (`v7`) + SolidJS (`v1.9`) + Tailwind CSS (`v4`) application:
  * `astro.config.mjs` — Site URL, integrations (`astro-icon`, `@astrojs/solid-js`, `astro-compress`, `@astrojs/sitemap`), Vite build options, and the `@styles` alias.
  * `src/content.config.ts` — Zod schema of the `recipes` collection (`status` is optional; dates are strings).
  * `src/pages/` — Routes (`index.astro`, `login.astro`, `404.astro`, `robots.txt.ts`, `rss.xml.js`, and `recipes/` routes: `[...slug].astro`, `[slug]/edit.astro`, `new.astro`).
  * `src/layouts/` — Page shells (`BaseLayout.astro`, `MarkdownRecipeLayout.astro`, `NotFoundLayout.astro`).
  * `src/components/astro/` — Astro components (`IngredientsList.astro`, `Link.astro`, `RecipeMarkdown.astro`, `RecipeSidebar.astro`, `RecipeSidebarSection.astro`).
  * `src/components/solid/` — SolidJS islands plus `formComponents/` and `forms/` (`RecipePage.tsx`, `RecipeCard.tsx`, `RecipeFilters.tsx`, `RecipeForm.tsx`, `IngredientsForm.tsx`, `LoginForm.tsx`, `CollapseComponent.tsx`, `OptimizedImage.tsx`).
  * `src/stores/` — Nanostores state (`apiStore.ts`: the persisted auth tokens).
  * `src/utils/` — API client/helpers (`api.ts`, `apiClient.ts`, `recipesAdapter.ts`, `interfaces.ts`, `mobileHelper.ts`) and image helpers (`src/utils/images/`). The `axiosClient` interceptor resolves failed requests to `null` instead of rejecting.
  * `src/content/recipes/` — Generated recipe Markdown (see above).
  * `src/styles/global.css` — Tailwind entry point; the theme colours live in its `@theme` block.
  * `.env.development`, `.env.production`, `env.tpl`, `tsconfig.json`.
* `scripts/` — Python utilities: `import_recipes.py` (used by CI) and `sync_assets.py` (not used by CI), with `requirements.txt`.
* Root tooling — `dev.sh`, `preview.sh`, `docker-compose.yaml` (an imgproxy service only, not the app), `prettier.config.js`.
* `Dockerfile` and `pm2.json` are leftovers from an SSR setup: they start `dist/server/entry.mjs`, which a static build never produces. They are not used for deployment.

## Path aliases (`astro/tsconfig.json`)

`@solidcomponents/*`, `@astrocomponents/*`, `@stores/*`, `@layouts/*`, `@utils/*`, `@styles/*`, `@src/*`. (`@solidstyles/*` points to a folder that does not exist.)

## Astro & Build Configuration Details

* **Dev toolbar:** Disabled.
* **Asset compression (`astro-compress`):** Image and SVG processing are intentionally disabled (`Image: false`, `SVG: false`). Recipe images are served from the CDN (`burnbookcdn.fauno.nl`) in pre-generated sizes and formats; see `src/utils/images/`.
* **Sitemap:** Excludes `/login` and `/recipes/*/edit`; single locale `es` → `es-ES`.
* **Vite:** `build.sourcemap: false` (saves memory in CI) and `build.assetsInlineLimit: 10240` (10 KB).
* **Tailwind v4:** Configured in CSS (`@theme` in `src/styles/global.css`). `tailwind.config.cjs` is **not loaded**: the `config` option passed to `@tailwindcss/vite` is ignored by the plugin, so the `@tailwindcss/forms` plugin and the `.btn` component defined there are not active. Change theme values in `global.css`; to use a JS plugin, add `@plugin` in CSS.

## Development & Verification

* **Package manager:** `pnpm` (enforced by `preinstall`). Run commands inside `astro/`.
* **Scripts:** `pnpm dev`, `pnpm build`, `pnpm preview`. `pnpm images` is broken: `scripts/generate-images.mjs` does not exist.
* **Verify changes with `pnpm build`.** There are no tests, no linter, and no `astro check` set up. CI uses Node 22.
* **Dev container (`dev.sh`):** Prefers `podman` over `docker`, supports `--shell` (`-s`), `--force` (`-f`), and `--pull` (`-p`), binds to the Tailscale IPv4 on hostname `vpsnew`, and adds `--security-opt label=disable` under Podman for SELinux. Runs the stock `node:22-alpine` image (pnpm via corepack) with `./astro` mounted at `/code` and the pnpm store in the `burnbook-pnpm-store` volume, and serves on host port 8300 (or a random port if that is taken).

## Coding & Contribution Conventions

* Respect attribution: keep references/links to original recipes when adapting or saving external recipes.
* Formatting: Prettier with `prettier-plugin-tailwindcss` (`prettier.config.js`), 2-space indentation. `.editor.config` is misnamed (editors look for `.editorconfig`).
* UI text is in Spanish.
* Keep shared state in `src/stores/` and shared logic in `src/utils/` rather than duplicating API/filtering logic inside components.
