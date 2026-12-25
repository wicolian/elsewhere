import { defineConfig } from "vitest/config";

// Threads, so the whole suite is one process. The slow proofs are in files of their own and run next to each other.
export default defineConfig({ test: { pool: "threads", maxWorkers: 4, testTimeout: 30_000 } });
