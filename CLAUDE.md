# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

**Burnbook** is a Spanish-locale (`es` / `es-ES`) Astro + SolidJS recipe collection app hosted at `https://burnbook.zh0nb.com`. It is used to save, organize, and browse personal recipes, modifications, and curated recipes from other sources while preserving original attribution.

## How content and deployment work

* **The site is a fully static build** (no SSR adapter). There is no server at runtime: no cookies, no response headers or status codes set from pages (`Astro.response.*` has no effect), no server-side auth.
* **The recipe API is the source of truth**, not the Markdown files. `scripts/import_recipes.py` fetches all recipes from the API and regenerates `astro/src/content/recipes/*.md`, deleting what was there first. Never hand-edit those Markdown files: the next import overwrites them.
* **CI** (`.github/workflows/update-content.yml`) runs on push to `master`, on a `repository_dispatch` of type `update_content` (sent when a recipe changes in the API), and manually. It imports recipes, commits them as "Automated Change: Update Recipes", builds, deploys `astro/dist` to Cloudflare Pages, and purges the Cloudflare cache.
* **Pull requests** run `.github/workflows/check.yml` (type check, lint, format, tests, build; no import or deploy). **Dependabot** (`.github/dependabot.yml`) opens weekly update PRs for the pnpm packages, GitHub Actions and the Python requirements; minor and patch updates are grouped.
* **Editing recipes** happens in the browser: `/login` gets a JWT from the API (`/token/`), stored in `localStorage` (`tokens`), and goes back to its `?next=` page (`safeRedirectPath` in `utils/auth.ts` accepts only paths on this site; default `/recipes/new`). The edit and new pages include `RequireLogin.astro`: `ensureSession()` (`utils/api.ts`) accepts an access token that has not expired, renews an expired one with the refresh token, and otherwise sends you to `/login?next=<this page>`. `RecipeForm` sends the form as multipart through `saveRecipe()` in `utils/api.ts`, with the token as a Bearer header. Keep the explicit multipart `Content-Type` there: with the client's default JSON header, axios silently converts `FormData` to JSON (and drops the image). Errors and expired sessions are shown inline, not with `alert()`. The static pages only show the change after CI rebuilds.
* The API (`*.fauno.nl`) and the site (`zh0nb.com`) are on different sites, so API cookies would be third-party: keep auth token-based.

## Repository Structure

* `astro/` — Astro (`v7`) + SolidJS (`v1.9`) + Tailwind CSS (`v4`) application:
  * `astro.config.mjs` — Site URL, integrations (`astro-icon`, `@astrojs/solid-js`, `astro-compress`, `@astrojs/sitemap`), Vite build options, and the `@styles` alias.
  * `src/content.config.ts` — Zod schema of the `recipes` collection (`status` is optional; dates are strings).
  * `src/pages/` — Routes (`index.astro`, `login.astro`, `plan.astro`, `404.astro`, `robots.txt.ts`, `rss.xml.js`, `form-options.json.ts`, `planner-data.json.ts`, and `recipes/` routes: `[...slug].astro`, `[slug]/edit.astro`, `new.astro`).
  * `src/layouts/` — Page shells (`BaseLayout.astro`, `MarkdownRecipeLayout.astro`, `NotFoundLayout.astro`).
  * `src/components/astro/` — Astro components (`IngredientsList.astro`, `Link.astro`, `RecipeMarkdown.astro`, `RecipeSidebar.astro`, `RecipeSidebarSection.astro`, `RecipeToolbar.astro`, `CookingMode.astro`, `ServingsScaler.astro`, `TextSizeControl.astro`, `ToolbarButton.astro`, `RequireLogin.astro`).
  * `src/components/solid/` — SolidJS islands plus `formComponents/` and `forms/` (`RecipePage.tsx`, `RecipeCard.tsx`, `RecipeFilters.tsx`, `RecipeForm.tsx`, `IngredientsForm.tsx`, `LoginForm.tsx`, `CollapseComponent.tsx`, `OptimizedImage.tsx`).
  * `src/stores/` — Nanostores state (`apiStore.ts`: the persisted auth tokens; `plannerStore.ts`: the meal plan).
  * `src/utils/` — API client/helpers (`api.ts`, `apiClient.ts`, `recipesAdapter.ts`, `interfaces.ts`, `mobileHelper.ts`), `ingredients.ts` (ingredient display text, shared by the page and the structured data), `seo.ts` (descriptions, share images, schema.org Recipe JSON-LD) and image helpers (`src/utils/images/`). The `axiosClient` interceptor resolves failed requests to `null` instead of rejecting.
  * `src/content/recipes/` — Generated recipe Markdown (see above).
  * `src/styles/global.css` — Tailwind entry point; the theme colours live in its `@theme` block.
  * `integrations/inline-script-csp.mjs` — Build step that adds each page's inline-script hashes as a CSP `<meta>` (see below), with its test.
  * `.env.development`, `.env.production`, `env.tpl`, `tsconfig.json`.
* `scripts/` — `import_recipes.py` (used by CI; fetches before deleting, so an API outage keeps the existing files), with `requirements.txt`. Recipe images are not downloaded: the site links to the CDN's pre-generated sizes.
* Root tooling — `dev.sh`, `.editorconfig`.

## Pages, SEO and security headers

* **Home page** (`index.astro`) renders `RecipePage` on the server (`client:load`) and hydrates it. Its first render must be identical on server and client: never read `window`/`navigator` during render; start from fixed values and update in `onMount` (see `SERVER_COLUMNS` and `isMobile` in `RecipePage.tsx`).
* **Recipe page tools:** `ServingsScaler.astro` rescales the ingredient lines (`data-ingredient` in `IngredientsList.astro`) with `scaleQuantity()` and `getIngredientText()` from `utils/ingredients.ts`; text quantities stay as written and the steps are not rescaled. `RecipeToolbar.astro`, above the steps, holds the buttons: "Editar" (always shown), "Modo cocina" (`CookingMode.astro`, Screen Wake Lock; hidden where unsupported), text size "A−"/"A+" (`TextSizeControl.astro`, scales in `utils/textScale.ts`: sets `--recipe-text-scale` on `<html>`, which the `recipe-text` utility in `global.css` uses to scale the text but not the spacing; remembered in `localStorage` and applied from `<head>` by `MarkdownRecipeLayout`, so nothing moves; print uses the default size) and "Imprimir"; each is a `ToolbarButton.astro` (link with `href`, button otherwise; `ic:` Material icon; `toolbar-button` / `toolbar-segment` utilities in `global.css`). Print styles use Tailwind's `print:` variant: one column as on a phone, no banner photo (just the title with a line under it), colours kept (`print-color-adjust: exact` in `global.css`) and darkened to the theme's `primary` so the page also prints in greyscale, time and servings side by side, references as QR codes in a row (rendered at build time with `qrcode`; the links are not printed), no buttons or tags, card sections kept on one page (`keepTogether` in `RecipeSidebarSection`), and a "Receta extraída de <url>" line with a QR code of the recipe's address.
* **Planner (`/plan`):** on the home page, "Planificar" (in the sticky search bar, `RecipeFilters`; icon only on narrow phones; remembered for the tab in `sessionStorage`) makes a click anywhere on a card add the recipe to the plan or take it out (handled on the card's wrapper in `RecipePage`, which prevents the link), with a label on the card's image (`planner/PlanCardBadge.tsx`: shown on hover, on cards in the plan and on touch screens) and a bottom bar while the plan has recipes (`planner/PlannerBar.tsx`); both render only after `onMount`, as the plan is in `localStorage`. The plan (slug → servings) and the ticked shopping-list lines (what the cook already has: crossed out and left out of "Copiar lista") are in `stores/plannerStore.ts`. `/plan` (`planner/PlannerPage.tsx`, `client:only`; the list's sticky header has "Compartir" (Web Share API, shown only where `navigator.share` exists) and "Copiar", which uses `utils/clipboard.ts`, which falls back to `execCommand` where the Clipboard API is missing, e.g. the dev server over http) fetches `/planner-data.json` (every recipe's title, servings and ingredients, written at build time) and has two steps: the recipes with their servings and scaled ingredients, then (`#lista`) the shopping list. The logic is in `utils/planner.ts`: ingredients grouped by name ignoring prefix, case and accents; quantities with the same unit and prefix added (kg/l into gr/ml, shown big from 1000); counted items rounded up in the totals; optional lines totalled apart and shown with their recipe.
* **Recipe form options:** the build writes the ingredient and unit lists to `/form-options.json`; the edit and new pages preload it and `IngredientsForm` reads it through `getIngredientOptions`/`getUnitOptions` (`utils/api.ts`), falling back to the API. The form rows can't render before their options: each select computes its initial selection and hidden value once, from the options.
* **`BaseLayout` props:** `description`, `image` (absolute URL for link previews), `ogType`, `jsonLd`, and `noindex` (used on `/login`, `/plan`, `/recipes/new` and the edit pages). It always emits the canonical URL and Open Graph tags. Recipe pages pass all of them through `MarkdownRecipeLayout`.
* **Sitemap** `lastmod` comes from each recipe's `updated` field (read in `astro.config.mjs`); `/login`, `/plan`, `/recipes/new` and edit pages are excluded.
* **`public/_headers`** (Cloudflare Pages): an **enforced** CSP (only this site, the API and the image CDN; no framing), `nosniff` and a referrer policy. A new external origin (API, CDN, script) must be added to the CSP there or browsers block it; `snap.sh` lists CSP violations. **Inline scripts:** the build's last integration (`integrations/inline-script-csp.mjs`, after `astro-compress`) adds a `<meta>` CSP to every page with `script-src 'self'` and the hash of each inline script as shipped; browsers enforce it together with the header (whose `'unsafe-inline'` is only there because a header can't hold per-page hashes). So inline `<script>`s (`is:inline`, `define:vars`, Astro's and Solid's) work without listing them, but inline event handlers (`onclick="…"`), `javascript:` URLs and scripts created at runtime with inline code are blocked: use `addEventListener` and bundled scripts. Inline styles stay allowed.
* **Caching:** pages are served with Pages' `max-age=0, must-revalidate` (browsers revalidate and get a 304 when unchanged) and cached on Cloudflare's servers, which CI purges on deploy. The zone's Cache Rule for `zh0nb.com` must keep **Browser TTL = Respect origin TTL**: with an override (it was 7 days until December 2026), browsers keep stale pages and `_headers` caching is ignored. Keep comments out of `_headers` blocks: an indented `#` line is not a comment there and the next header is lost.

## Path aliases (`astro/tsconfig.json`)

`@solidcomponents/*`, `@astrocomponents/*`, `@stores/*`, `@layouts/*`, `@utils/*`, `@styles/*`, `@src/*`.

## Astro & Build Configuration Details

* **Dev toolbar:** Disabled.
* **Asset compression (`astro-compress`):** Image and SVG processing are intentionally disabled (`Image: false`, `SVG: false`). Recipe images are served from the CDN (`burnbookcdn.fauno.nl`) in pre-generated sizes and formats; see `src/utils/images/`.
* **Sitemap:** Excludes `/login` and `/recipes/*/edit`; single locale `es` → `es-ES`.
* **Vite:** `build.sourcemap: false` (saves memory in CI) and `build.assetsInlineLimit: 10240` (10 KB).
* **Tailwind v4:** Configured entirely in CSS: theme colours in the `@theme` block and custom classes (`btn`, `btn-primary`, `bk-accent`, `tag-*`, …) as `@utility` in `src/styles/global.css`. There is no `tailwind.config.*`; to add a plugin, use `@plugin` in that file. Form elements are styled by `global.css` itself (no `@tailwindcss/forms`).

## Development & Verification

* **Package manager:** `pnpm` (enforced by `preinstall`). Run commands inside `astro/`.
* **Scripts:** `pnpm dev`, `pnpm build`, `pnpm check` (`astro check`), `pnpm lint` (ESLint, `astro/eslint.config.js`), `pnpm format` / `pnpm format:check` (Prettier), `pnpm test` (Vitest), `pnpm preview`. pnpm itself is pinned by `packageManager` in `package.json` (via corepack).
* **Tests:** Vitest unit tests for the pure helpers in `src/utils/` (`*.test.ts` next to the module). `vitest.config.ts` reuses Astro's Vite config (aliases); `pnpm test` runs in production mode so `.env.production` is loaded. Components and pages have no tests: check those in the browser.
* **Check visual changes in a real browser** with `tools/claude/screenshots/` (see its README): `snap.sh` builds the site, screenshots 6 pages × 2 viewports and lists console errors/CSP violations; `compare.sh` diffs two runs. Use it before/after anything that changes layout or styles, and `ONLY=<page>` for single-page changes. It is for Claude, not part of the site.
* **Verify changes with `pnpm check`, `pnpm lint`, `pnpm format:check`, `pnpm test` and `pnpm build`.** CI runs all five and deploys nothing if any fails, so keep `astro check` and ESLint at 0 errors (ESLint warnings, now only `no-explicit-any`, do not fail CI; values a Solid component reads once on purpose, such as a form's initial data, are marked with a comment or read through `untrack`) and run `pnpm format` before committing. Prefix intentionally unused variables with `_`. CI uses Node 22.
* **Dev container (`dev.sh`):** Prefers `podman` over `docker`, supports `--shell` (`-s`), `--force` (`-f`), and `--pull` (`-p`), binds to the Tailscale IPv4 on hostname `vpsnew`, and adds `--security-opt label=disable` under Podman for SELinux. Runs the stock `node:22-alpine` image (pnpm via corepack) with `./astro` mounted at `/code` and the pnpm store in the `burnbook-pnpm-store` volume, and serves on host port 8300 (or a random port if that is taken). Vite only accepts this machine's hostnames (`--allowed-hosts`, computed by the script). `./dev.sh --preview` builds and serves the production site instead.

## Coding & Contribution Conventions

* Respect attribution: keep references/links to original recipes when adapting or saving external recipes.
* Add formatting-only commits (e.g. after a Prettier upgrade) to `.git-blame-ignore-revs`.
* Formatting: Prettier with `prettier-plugin-astro` and `prettier-plugin-tailwindcss` (`astro/prettier.config.mjs`; generated recipes and `public/` are ignored), 2-space indentation (`.editorconfig`; `scripts/import_recipes.py` uses tabs).
* UI text is in Spanish.
* Keep shared state in `src/stores/` and shared logic in `src/utils/` rather than duplicating API/filtering logic inside components.
