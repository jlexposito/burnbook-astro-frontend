# Burnbook

[![Update content](https://github.com/jlexposito/burnbook-astro-frontend/actions/workflows/update-content.yml/badge.svg)](https://github.com/jlexposito/burnbook-astro-frontend/actions/workflows/update-content.yml)

**Live site:** [burnbook.zh0nb.com](https://burnbook.zh0nb.com)

Burnbook is a Spanish-language (`es-ES`) web app for saving, organizing, and browsing recipes—including our own creations, tweaks, and favorites from other creators. We always credit the original source and link back to the original recipe whenever possible.

## Tech Stack

* **Frontend:** [Astro](https://astro.build/) (static build) + [SolidJS](https://www.solidjs.com/) + [Tailwind CSS](https://tailwindcss.com/)
* **State & Content:** Nanostores, Markdown recipes generated from the recipe API (`astro/src/content/recipes/`), RSS (`/rss.xml`), and Sitemap (`@astrojs/sitemap`)
* **Utilities:** `astro-compress` and Python scripts (`scripts/import_recipes.py`, `scripts/sync_assets.py`)
* **Hosting:** Cloudflare Pages, deployed by GitHub Actions

## Project Layout

* `astro/` — Astro & SolidJS frontend application: pages, components, stores, and recipe content (`src/content/recipes/`).
* `scripts/` — Python scripts for importing recipes from the API and syncing image assets.
* `dev.sh` — Runs the dev server (or, with `--preview`, the production build) in a container.
* `docker-compose.yaml` — An [imgproxy](https://imgproxy.net/) service for image processing.

## Getting Started

This project uses **`pnpm`** for Node dependencies (`preinstall` enforces `pnpm`).

### Local Development

```bash
cd astro
pnpm install
pnpm dev
```

Other useful scripts in `astro/package.json`:

```bash
pnpm build     # Build production bundle
pnpm check     # Type check (astro check), also run by CI
pnpm preview   # Preview production build
```

### Containerized Development (Podman / Docker)

`./dev.sh` runs the dev server in a container (supports `-s` / `--shell`, `--preview`, `-f` / `--force`, and `-p` / `--pull`). It serves on port 8300 and is reachable by this machine's hostname.

## How Recipes Get Published

Recipes live in the Burnbook API. The Markdown files in `astro/src/content/recipes/` are generated from it, so don't edit them by hand: the next import overwrites them.

The [Update content](.github/workflows/update-content.yml) workflow runs on every push to `master`, when the API sends an `update_content` event, or manually. It:

1. Imports all recipes from the API (`scripts/import_recipes.py`) and commits any changes.
2. Type checks and builds the site.
3. Deploys `astro/dist` to Cloudflare Pages and purges the Cloudflare cache.

## Build, SEO & Asset Notes

* **Locale & Sitemap:** Spanish (`es` / `es-ES`) is the default locale. The sitemap excludes `/login` and `/recipes/*/edit`.
* **Images:** Recipe images are served from a CDN in pre-generated sizes and formats (AVIF, WebP, JPEG), so image and SVG processing are disabled in `astro-compress` (`Image: false`, `SVG: false`).
* **CI Build Performance:** Production builds disable sourcemaps (`sourcemap: false`) to reduce memory use in GitHub Actions; assets under 10 KB are inlined (`assetsInlineLimit: 10240`).

## Attribution & Ethics

Recipes adapted or collected from external sources should include clear attribution and a link to the original author or publication. Never claim someone else's recipe as an original creation.
