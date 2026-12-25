import { measured, type Measured } from "../build/measured";
import readme from "../../../../../packages/elsewhere/README.md?raw";

const { here, cloud } = measured(readme);

const hasWorld = (what: string) => /world|there$/.test(what) && !what.includes("no world");

export function EngineNumbers() {
  return (
    <>
      <Costs of={here} on="On a table with 10,010 rows" />
      {cloud.length > 0 && <Costs of={cloud} on="The same in Convex's cloud" />}
    </>
  );
}

function Costs({ of, on }: { of: Measured[]; on: string }) {
  const most = Math.max(...of.map(({ ms }) => ms));
  return (
    <div className="table measured" role="region" aria-label={on} tabIndex={0}>
      <table>
        <caption>{on}</caption>
        <thead>
          <tr>
            <th scope="col">Operation</th>
            <th scope="col">
              <span className="wide-title">Milliseconds</span>
              <abbr title="Milliseconds">ms</abbr>
            </th>
            <th scope="col">
              <span className="wide-title">Documents read</span>
              <abbr title="Documents read">Read</abbr>
            </th>
            <th scope="col">Written</th>
          </tr>
        </thead>
        <tbody>
          {of.map(({ what, ms, read, written }) => (
            <tr key={what}>
              <th scope="row">{words(what)}</th>
              <td className={hasWorld(what) ? "has-world" : ""}>
                {ms.toFixed(1)}
                <i style={{ width: `${(ms / most) * 100}%` }} />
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
