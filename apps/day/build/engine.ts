import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import type { Plugin } from "vite";

const ENGINE = fileURLToPath(new URL("../../../packages/elsewhere/", import.meta.url));
const { version } = JSON.parse(await readFile(join(ENGINE, "package.json"), "utf8")) as { version: string };
const FILE = `get/elsewhere-${version}.tgz`;

const cloud = /^(.+)\.convex\.cloud$/.exec(process.env.VITE_CONVEX_URL ?? "")?.[1];
/** Where npm finds the engine: on the site that is being built, or on the real one while you work on your machine. */
export const ENGINE_ADDRESS = `${cloud ?? "https://adept-wombat-789"}.convex.site/${FILE}`;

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
  if (!readme.includes(FILE)) throw new Error(`The README of the engine should say how to install ${FILE}.`);
  const folder = await mkdtemp(join(tmpdir(), "elsewhere-"));
  try {
    // The build of the engine runs first: it is its `prepack`.
    await promisify(execFile)("pnpm", ["pack", "--out", join(folder, "engine.tgz")], { cwd: ENGINE });
    return await readFile(join(folder, "engine.tgz"));
  } finally {
    await rm(folder, { recursive: true });
  }
}
