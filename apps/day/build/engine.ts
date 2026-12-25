import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import type { Plugin } from "vite";
import { SITE } from "../src/docs/site.ts";

const ENGINE = fileURLToPath(new URL("../../../packages/elsewhere/", import.meta.url));
const { version } = JSON.parse(await readFile(join(ENGINE, "package.json"), "utf8")) as { version: string };
const FILE = `get/elsewhere-${version}.tgz`;

/** Where npm finds the engine. */
export const ENGINE_ADDRESS = `${SITE}/${FILE}`;

/** Packs the engine as npm would publish it and puts it on the site, so an app can install it from there. */
export function engineToInstall(): Plugin {
  return {
    name: "engine-to-install",
    async generateBundle() {
      this.emitFile({ type: "asset", fileName: FILE, source: await pack() });
    },
  };
}

async function pack() {
  const readme = await readFile(join(ENGINE, "README.md"), "utf8");
  if (!readme.includes(ENGINE_ADDRESS))
    throw new Error(`The README of the engine should name ${ENGINE_ADDRESS}.`);
  const folder = await mkdtemp(join(tmpdir(), "elsewhere-"));
  try {
    // The build of the engine runs first: it is its `prepack`.
    await promisify(execFile)("pnpm", ["pack", "--out", join(folder, "engine.tgz")], { cwd: ENGINE });
    return await readFile(join(folder, "engine.tgz"));
  } finally {
    await rm(folder, { recursive: true });
  }
}
