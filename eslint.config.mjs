import { defineConfig, globalIgnores } from "eslint/config";
import nextCoreWebVitals from "eslint-config-next/core-web-vitals";

export default defineConfig([
  // Keep the starter on the flat config export that actually runs under the pinned ESLint/Next toolchain.
  ...nextCoreWebVitals,
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts"]),
  {
    // Two React-Compiler rules do not fit a browser-only app whose first paint must match the
    // server: every "read localStorage, then set state" happens *after* mount on purpose, and the
    // manual memoization below is what keeps the bell list from re-rendering on every keystroke.
    // They stay visible as warnings instead of blocking `npm run lint`.
    rules: {
      "react-hooks/set-state-in-effect": "warn",
      "react-hooks/preserve-manual-memoization": "warn",
      // The chat keeps its scroll bookkeeping (offsets, last-sent timestamps) in refs and reads
      // `Date.now()` inside pointer/scroll handlers only. The compiler cannot tell those apart
      // from render code, so the two rules stay as warnings instead of blocking the build.
      "react-hooks/refs": "warn",
      "react-hooks/purity": "warn",
    },
  },
]);
