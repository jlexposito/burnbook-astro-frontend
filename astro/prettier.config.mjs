// Prettier: run with `pnpm format`; CI runs `pnpm format:check`.
// Indentation comes from the repo's .editorconfig.
export default {
  plugins: ["prettier-plugin-astro", "prettier-plugin-tailwindcss"],
  // Tailwind v4: where the theme lives, so classes are sorted correctly
  tailwindStylesheet: "./src/styles/global.css",
  overrides: [{ files: "*.astro", options: { parser: "astro" } }],
};
