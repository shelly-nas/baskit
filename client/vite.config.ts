import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// In development the APIs run separately (docker compose: the Baskit server on
// port 3002, the supermarket-scraper on 3001); in the image nginx proxies them,
// so the app only ever calls relative /api paths.
const api = process.env.BASKIT_API ?? "http://localhost:3002";
const discounts = process.env.DISCOUNT_API ?? "http://localhost:3001";

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      "/api/discounts": {
        target: discounts,
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/discounts/, "/api/public/v1"),
      },
      "/api": api,
    },
  },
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
