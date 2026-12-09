// ESLint flat config: JS + TypeScript + Astro + Solid recommended rules.
// Run with `pnpm lint` (CI runs it too).
import { defineConfig } from "eslint/config";
import js from "@eslint/js";
import tseslint from "typescript-eslint";
import astro from "eslint-plugin-astro";
import solid from "eslint-plugin-solid/configs/typescript";
import globals from "globals";

export default defineConfig(
  {
    ignores: [
      "dist/",
      ".astro/",
      ".tmp-snap/",
      "test-results/",
      "playwright-report/",
      "src/content/",
      "src/env.d.ts",
    ],
  },
  js.configs.recommended,
  tseslint.configs.recommended,
  astro.configs.recommended,
  { files: ["**/*.{ts,tsx}"], ...solid },
  { languageOptions: { globals: { ...globals.browser, ...globals.node } } },
  {
    files: ["public/sw.js"],
    languageOptions: { globals: globals.serviceworker },
  },
  {
    rules: {
      // The select/tags libraries are loosely typed; keep `any` visible, not fatal
      "@typescript-eslint/no-explicit-any": "warn",
      // `_name` marks something unused on purpose (e.g. the first half of splitProps)
      "@typescript-eslint/no-unused-vars": [
        "error",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
          destructuredArrayIgnorePattern: "^_",
        },
      ],
    },
  },
);
