import { clock } from "day-rules";
import { useState } from "react";
import * as engine from "./ledger";
import type { From, Ledger, Side } from "./ledger";

const FROM: Record<From, string> = { own: "its own", history: "from history", table: "from the table" };
const STEP = 15;
const LAST = 23 * 60 + 45;

/** One table and one world of it. Everything the component stores for them is on the page and changes as you go. */
export function LedgerDemo() {
  const [ledger, setLedger] = useState(() => engine.open(engine.START));
  const [settle, setSettle] = useState<Record<string, Side>>({});
  const [says, setSays] = useState("A world is open. Change a time on either side.");
  const { rows, world } = ledger;
  const clashes = engine.clashes(ledger);

  const go = (next: Ledger, sentence: string) => {
    setLedger(next);
    setSays(sentence);
  };
  const begin = () => {
    setSettle({});
    go(engine.open(ledger), "Open. That wrote a row of its own, and copied none of yours.");
  };
  const real = (id: string, start: number) => {
    const next = engine.write(ledger, id, start);
    const kept = next.history.length > ledger.history.length;
    const quiet = world
      ? "Already kept in this epoch, so nothing more to write."
      : "No world is open, so nothing is kept.";
    go(
      next,
      kept ? "Reality moved. What the row was is kept in history, because a world still looks at it." : quiet,
    );
  };
  const inWorld = (id: string, start: number) =>
    go(
      engine.writeInWorld(ledger, id, start),
      "The world has a row of its own now. Reality has not noticed.",
    );
  const merge = () => {
    const merged = engine.merge(ledger, settle);
    if (merged)
      go(merged, "Merged, in one transaction. The world is closed, and what was kept for it is gone.");
    else
      setSays("Nothing was written. Both sides changed the same field, so say who is right and merge again.");
  };

  return (
    <div className="ledger">
      <table>
        <thead>
          <tr>
            <th scope="col">Your table</th>
            <th scope="col">Reality</th>
            <th scope="col">{world ? "The world" : "No world"}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ id, title, start }) => {
            const there = world && engine.seen(ledger, id);
            return (
              <tr key={id}>
                <th scope="row">{title}</th>
                <td>
                  <Time where="in reality" {...{ title, start }} change={(to) => real(id, to)} />
                </td>
                <td className={there ? `from-${there.from}` : ""}>
                  {there && (
                    <>
                      <Time
                        where="in the world"
                        {...{ title }}
                        start={there.start}
                        change={(to) => inWorld(id, to)}
                      />
                      <small>{FROM[there.from]}</small>
                    </>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {world &&
        clashes.map(({ row, base, world: wants }) => (
          <fieldset key={row.id} className="clash">
            <legend>
              {row.title} was {clock(base)}. Both sides changed it.
            </legend>
            {(["reality", "world"] as const).map((side) => (
              <button
                key={side}
                type="button"
                aria-pressed={settle[row.id] === side}
                onClick={() => setSettle({ ...settle, [row.id]: side })}
              >
                {side === "reality" ? `Reality: ${clock(row.start)}` : `The world: ${clock(wants)}`}
              </button>
            ))}
          </fieldset>
        ))}
      <div className="moves">
        {world ? (
          <>
            <button type="button" className="go" onClick={merge}>
              Merge
            </button>
            <button
              type="button"
              className="quiet"
              onClick={() =>
                go(
                  engine.refresh(ledger),
                  "Refreshed. It left again from reality as it is now, with its own changes on top.",
                )
              }
            >
              Refresh
            </button>
            <button
              type="button"
              className="quiet"
              onClick={() => go(engine.discard(ledger), "Thrown away. Reality never knew.")}
            >
              Throw it away
            </button>
          </>
        ) : (
          <button type="button" className="go" onClick={begin}>
            Open a world
          </button>
        )}
        <p className="said" role="status">
          {says}
        </p>
      </div>

      <Stored ledger={ledger} />
    </div>
  );
}

type TimeProps = { title: string; where: string; start: number; change(to: number): void };

function Time({ title, where, start, change }: TimeProps) {
  return (
    <span className="time">
      <button
        type="button"
        aria-label={`${title} ${where}, earlier`}
        onClick={() => change(Math.max(0, start - STEP))}
      >
        −
      </button>
      <b>{clock(start)}</b>
      <button
        type="button"
        aria-label={`${title} ${where}, later`}
        onClick={() => change(Math.min(LAST, start + STEP))}
      >
        +
      </button>
    </span>
  );
}

/** The component's own tables, as rows. */
function Stored({ ledger: { epoch, history, world, last } }: { ledger: Ledger }) {
  const tables: [name: string, rows: string[]][] = [
    ["reality", [`epoch: ${epoch}, watched: ${!!world}`]],
    ["worlds", world ? [`open, left in epoch ${world.epoch}`] : last ? [last] : []],
    ["history", history.map((row) => `${row.id}, epoch ${row.epoch}, before: ${clock(row.before)}`)],
    ["filed", history.map((row) => `${row.id}, epoch ${row.epoch}`)],
    [
      "overlay",
      (world?.overlay ?? []).map((row) => `${row.id}, doc: ${clock(row.doc)}, base: ${clock(row.base)}`),
    ],
  ];
  return (
    <dl className="stored">
      {tables.map(([name, rows]) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd>{rows.length ? rows.map((row) => <span key={row}>{row}</span>) : <i>empty</i>}</dd>
        </div>
      ))}
    </dl>
  );
}
