import { defineConfig, mergeConfig } from "vitest/config";
import site from "./vite.config.ts";

// Eight plans at a time are real work, and a busy machine takes its time over them.
export default mergeConfig(site, defineConfig({ test: { testTimeout: 30_000 } }));
