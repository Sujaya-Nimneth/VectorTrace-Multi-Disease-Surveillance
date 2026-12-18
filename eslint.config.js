import js from "@eslint/js";
import eslintPluginPrettier from "eslint-plugin-prettier/recommended";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    ignores: ["dist", ".output", ".vinxi", ".wrangler", ".cloudflare", ".tanstack", "coverage"],
  },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ["**/*.{ts,tsx}"],
    languageOptions: {
      ecmaVersion: 2020,
      globals: { ...globals.browser, ...globals.node },
    },
    plugins: {
      "react-hooks": reactHooks,
      "react-refresh": reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "server-only",
              message:
                "TanStack Start does not use the Next.js `server-only` package. Rename the module to `*.server.ts` or mark it with `@tanstack/react-start/server-only`.",
            },
          ],
          patterns: [
            {
              group: ["*.css", "**/*.css", "*.css?*", "**/*.css?*"],
              message:
                "Do not import CSS files in components or routes; place global styles in src/styles.css.",
            },
          ],
        },
      ],
      "react-refresh/only-export-components": ["warn", { allowConstantExport: true }],
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
    },
  },
  {
    files: ["src/routes/__root.tsx", "src/astryx-themes.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "server-only",
              message:
                "TanStack Start does not use the Next.js `server-only` package. Rename the module to `*.server.ts` or mark it with `@tanstack/react-start/server-only`.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["src/**/*.tsx"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: 'JSXOpeningElement[name.name="div"]',
          message:
            "Use Astryx layout components (Box, Stack, HStack, VStack, Grid, Center) instead of raw <div>.",
        },
        {
          selector: 'JSXOpeningElement[name.name="span"]',
          message: "Use Astryx Text or inline components instead of raw <span>.",
        },
        {
          selector: 'JSXAttribute[name.name="style"]',
          message:
            "Style with Astryx component props or token-backed Tailwind utilities instead of inline style={{...}}.",
        },
        {
          selector:
            'JSXAttribute[name.name="className"] Literal[value=/\\[(?:#[0-9a-fA-F]{3,8}|-?\\d+(?:\\.\\d+)?px)\\]/]',
          message: "Use token-backed Tailwind utilities instead of arbitrary hex/px values.",
        },
        {
          selector:
            'JSXAttribute[name.name="className"] TemplateElement[value.raw=/\\[(?:#[0-9a-fA-F]{3,8}|-?\\d+(?:\\.\\d+)?px)\\]/]',
          message: "Use token-backed Tailwind utilities instead of arbitrary hex/px values.",
        },
      ],
    },
  },
  {
    files: ["src/hooks/**/*.{ts,tsx}", "src/components/TopBar.tsx"],
    rules: {
      "react-refresh/only-export-components": "off",
    },
  },
  {
    // TanStack file routes export a Route object and register page components internally.
    files: ["src/routes/**/*.tsx"],
    rules: { "react-refresh/only-export-components": "off" },
  },
  eslintPluginPrettier,
);
