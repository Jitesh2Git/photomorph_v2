import { defineConfig } from "vitest/config";

// Unit tests: plain TypeScript (schemas, helpers) in Node, next to the code as
// *.test.ts. Pages and flows are covered by Playwright in e2e/ instead.
export default defineConfig({
  // Resolve the "@/..." imports from tsconfig.json (built into Vite 8).
  resolve: { tsconfigPaths: true },
  test: {
    environment: "node",
    include: ["**/*.test.ts"],
  },
});
