import { dirname } from "path";
import { fileURLToPath } from "url";
import { FlatCompat } from "@eslint/eslintrc";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const compat = new FlatCompat({
  baseDirectory: __dirname,
});

const eslintConfig = [
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  {
    ignores: [
      "node_modules/**",
      ".next/**",
      "out/**",
      "build/**",
      "next-env.d.ts",
      "**/*.d.ts", // Ignore all TypeScript declaration files
    ],
    rules: {
      "@typescript-eslint/no-explicit-any": "warn", // Relax to warning instead of error
      "@typescript-eslint/no-unused-vars": [
        "warn",
        {
          argsIgnorePattern: "^_", // Ignore unused parameters starting with underscore
          varsIgnorePattern: "^_", // Ignore unused variables starting with underscore
          caughtErrorsIgnorePattern: "^_", // Ignore unused catch variables starting with underscore
        },
      ],
    },
  },
];

export default eslintConfig;
