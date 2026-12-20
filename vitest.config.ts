import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Crash cases each boot another Node + Omega runtime alongside the workers.
    maxWorkers: 3,
    maxConcurrency: 3,
    include: ["packages/*/test/**/*.test.ts", "apps/*/test/**/*.test.ts"],
    coverage: {
      provider: "v8",
      reporter: ["text", "lcov"],
      reportsDirectory: "coverage",
      include: ["packages/*/src/**/*.ts", "apps/*/src/**/*.ts"],
    },
  },
});
