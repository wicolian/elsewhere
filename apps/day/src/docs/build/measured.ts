export type Measured = { what: string; ms: number; read: string; written: string };

/**
 * The tables in the README of the engine, which `pnpm prove` prints. Every number on the site is read from there, so the
 * two cannot differ. The second table is for Convex's cloud, and stands under a heading of its own once it was measured.
 */
export function measured(readme: string): { here: Measured[]; cloud: Measured[] } {
  const [here, cloud = ""] = readme.split("### In Convex's cloud\n");
  const table = (text: string) =>
    text
      .split("\n")
      .map((line) => /^\| (.+?) +\| +([\d.]+) \| +(\d*) \| +(\d*) \|$/.exec(line))
      .filter((found) => found !== null)
      .map(([, what, ms, read, written]) => ({
        what: what!,
        ms: Number(ms),
        read: read!,
        written: written!,
      }));
  const found = { here: table(here!), cloud: table(cloud) };
  if (!found.here.length) throw new Error("The README of the engine has no table of numbers any more.");
  return found;
}
