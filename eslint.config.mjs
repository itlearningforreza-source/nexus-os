import nextConfig from "eslint-config-next";

/** Nexus OS — flat config (ESLint 9). Converted from .eslintrc.json. */
const reactHooksCompilerOff = {
  // react-hooks v6 ships React Compiler lints; repo targets React 18.
  "react-hooks/immutability": "off",
  "react-hooks/globals": "off",
  "react-hooks/refs": "off",
  "react-hooks/memoized-effect-dependencies": "off",
  "react-hooks/exhaustive-effect-dependencies": "off",
  "react-hooks/set-state-in-effect": "off",
  "react-hooks/no-deriving-state-in-effects": "off",
  "react-hooks/error-boundaries": "off",
  "react-hooks/purity": "off",
  "react-hooks/set-state-in-render": "off",
  "react-hooks/invariant": "off",
  "react-hooks/todo": "off",
  "react-hooks/syntax": "off",
  "react-hooks/unsupported-syntax": "off",
  "react-hooks/config": "off",
  "react-hooks/gating": "off",
  "react-hooks/rule-suppression": "off",
  "react-hooks/fbt": "off",
  "react-hooks/component-hook-factories": "off",
  "react-hooks/memo-dependencies": "off",
  "react-hooks/incompatible-library": "off",
  "react-hooks/preserve-manual-memoization": "off",
  "react-hooks/use-memo": "off",
  "react-hooks/void-use-memo": "off",
  "react-hooks/static-components": "off",
  "react-hooks/capitalized-calls": "off",
  "react-hooks/hooks": "off",
  // kept ON: react-hooks/rules-of-hooks, react-hooks/exhaustive-deps
  "@next/next/no-location-assign-relative-destination": "off",
};

const nexusConfig = [
  ...nextConfig,
  {
    ignores: [
      "node_modules/**",
      ".next/**",
      "out/**",
      "build/**",
      "eslint-output.json",
      "playwright-report/**",
      "coverage/**",
      "releases/**",
      "test-results/**",
      "data/**",
      "*.tsbuildinfo",
      "**/*.mjs",
    ],
  },
  {
    rules: {
      ...reactHooksCompilerOff,
      "no-debugger": "error",
      "no-empty": ["error", { allowEmptyCatch: false }],
      "@next/next/no-page-custom-font": "off",
    },
  },
];

export default nexusConfig;