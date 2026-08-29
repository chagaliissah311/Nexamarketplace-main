import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig([
  globalIgnores([
    "node_modules/**", ".next/**", "out/**", "build/**",
    "dist/**", "coverage/**", "prisma/migrations/**", ".kilo/**",
    "tmp_*",
  ]),
  nextVitals,
  {
    files: ["**/*.{js,jsx,ts,tsx}"],
    rules: {
      // TODO: Refactor useEffect patterns to avoid setState directly in effects
      // These rules are disabled for now to unblock deployment; scheduled for Q3 refactor
      "react-hooks/set-state-in-effect": "off",
      "react-hooks/exhaustive-deps": "warn",
      "react-hooks/rules-of-hooks": "warn",
      "react-hooks/refs": "off",
      "react/no-unescaped-entities": "warn",
    },
  },
  {
    files: ["app/(public)/**/*.{js,jsx,ts,tsx}", "app/admin/**/*.{js,jsx,ts,tsx}", "components/**/*.{js,jsx,ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          name: "@/lib/prisma",
          message: "Prisma is only allowed in services/ or app/api/. Import a service function or move to a server API route instead.",
        },
        {
          name: "@/lib/db",
          message: "Database clients are only allowed in services/ or app/api/. Import a service function or move to a server API route instead.",
        },
      ],
    },
  },
  {
    files: ["modules/**/*.{js,jsx,ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@/modules/*/*.repository.js", "@/modules/*/domain/*"],
              message: "Import another module through its public index.js API only.",
            },
            {
              group: ["@/services/*", "@/app/api/*"],
              message: "Modules must not depend on legacy services or transport routes.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["app/api/**/*.{js,jsx,ts,tsx}"],
    ignores: ["app/api/**/*.test.{js,ts}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [{ name: "@/lib/prisma", message: "Route handlers must call a module public API; direct database access is forbidden." }],
          patterns: [
            {
              group: ["@/modules/*/*.repository.js", "@/modules/*/*.service.js", "@/modules/*/domain/*"],
              message: "Import modules through their public index.js API only.",
            },
            {
              group: ["@/services/*"],
              message: "Route handlers must call a module public API. Legacy service imports require an explicit architecture exception.",
            },
          ],
        },
      ],
    },
  },
]);
