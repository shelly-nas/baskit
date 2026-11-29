import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// In development the API runs separately (docker compose: port 3002); in the
// image nginx proxies /api, so the app only ever calls relative /api paths.
const api = process.env.BASKIT_API ?? "http://localhost:3002";

export default defineConfig({
  plugins: [react()],
  server: { proxy: { "/api": api } },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["src/test/setup.ts"],
    css: false,
    // Whole flows through several pages take a while on a slow machine (the Pi).
    testTimeout: 20_000,
    coverage: {
      provider: "v8",
      include: ["src/**"],
      // The entry point only mounts the app; the test helpers are not app code.
      exclude: ["src/main.tsx", "src/test/**", "src/**/*.test.{ts,tsx}", "src/**/*.css"],
      reporter: ["text", "json-summary"],
      thresholds: { lines: 80, branches: 80, functions: 80, statements: 80 },
    },
  },
});
