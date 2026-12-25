import { defineConfig } from "vitest/config";

// Its own config, so the website's one stays about the website.
export default defineConfig({ test: { environment: "edge-runtime", include: ["convex/**/*.test.ts"], testTimeout: 60_000 } });
