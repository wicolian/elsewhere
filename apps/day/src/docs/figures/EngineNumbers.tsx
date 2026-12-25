import readme from "../../../../../packages/elsewhere/README.md?raw";

type Measured = { what: string; ms: number; read: string; written: string };

/** The table of the README, which `pnpm prove` prints. It is read from there, so the two cannot differ. */
const MEASURED: Measured[] = readme
  .split("\n")
  .map((line) => /^\| (.+?) \| ([\d.]+) \| (\d*) \| (\d*) \|$/.exec(line))
  .filter((found) => found !== null)
  .map(([, what, ms, read, written]) => ({ what: what!, ms: Number(ms), read: read!, written: written! }));
if (!MEASURED.length) throw new Error("The README of the engine has no table of numbers any more.");

const MOST = Math.max(...MEASURED.map(({ ms }) => ms));
const hasWorld = (what: string) => /world|there$/.test(what) && !what.includes("no world");

export function EngineNumbers() {
  return (
    <div className="table measured" role="region" aria-label="What a world costs" tabIndex={0}>
      <table>
        <thead>
          <tr>
            <th scope="col">On a table with 10,010 rows</th>
            <th scope="col">Milliseconds</th>
            <th scope="col">Documents read</th>
            <th scope="col">Written</th>
          </tr>
        </thead>
        <tbody>
          {MEASURED.map(({ what, ms, read, written }) => (
            <tr key={what}>
              <th scope="row">{words(what)}</th>
              <td className={hasWorld(what) ? "has-world" : ""}>
                {ms.toFixed(1)}
                <i style={{ width: `${(ms / MOST) * 100}%` }} />
              </td>
              <td>{read}</td>
              <td>{written}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const words = (what: string) =>
  what.split("`").map((part, i) => (i % 2 ? <code key={part}>{part}</code> : part));
