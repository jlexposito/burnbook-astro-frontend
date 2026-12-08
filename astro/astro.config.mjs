import Compress from 'astro-compress'
import { defineConfig } from 'astro/config'
import icon from 'astro-icon'
import tailwindcss from '@tailwindcss/vite'
import path from 'path'
import sitemap from '@astrojs/sitemap'
import solidJs from '@astrojs/solid-js'

export default defineConfig({
  site: 'https://burnbook.zh0nb.com',
  devToolbar: {
    enabled: false,
  },

  integrations: [
    icon(),
    solidJs(),
    Compress({
      Image: false,  // 👈 Tell it to stop processing raster images
      SVG: false     // 👈 Tell it to stop processing vector SVGs
    }),
    sitemap({
      filter: (page) => {
        // Normalize the page URL to a pathname
        const pathname = new URL(page, 'https://burnbook.zh0nb.com').pathname

        // Exclude login page(s)
        if (pathname === '/login' || pathname === '/login/') return false

        // Exclude all /recipes/*/edit pages
        if (pathname.startsWith('/recipes/') && pathname.includes('/edit')) return false

        // Include everything else
        return true
      },
      lastmod: new Date(),
      i18n: {
        defaultLocale: 'es', // All urls that don't contain `en` after `https://domain/` will be treated as default locale, i.e. `es`
        locales: {
          es: 'es-ES', // The `defaultLocale` value must present in `locales` keys
        },
      },
    }),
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
        '@styles': path.resolve('./src/styles'), // adjust path to your styles folder
      },
    },
  },
})
