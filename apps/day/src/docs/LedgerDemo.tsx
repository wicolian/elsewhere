import { useState } from "react";
import { clashes, inCopy, merge, move, settle, START, write } from "./ledger";

/** Two sheets: the real rows, and a copy that holds only what somebody wrote in it. */
export function LedgerDemo() {
  const [ledger, setLedger] = useState(START),
    [turn, setTurn] = useState(0);
  const copy = inCopy(ledger),
    own = Object.keys(ledger.written).length,
    stuck = clashes(ledger);

  // Reality first moves a row the copy left alone, and then one that it wrote, so both rules get seen.
  const live = () => {
    const free = ledger.reality.filter((row) => !(row.id in ledger.written)),
      taken = ledger.reality.filter((row) => row.id in ledger.written);
    const from = turn % 2 && taken.length ? taken : free.length ? free : taken;
    setLedger(move(ledger, from[(turn * 5 + 1) % from.length]!.id, 7));
    setTurn(turn + 1);
  };

  return (
    <div className="ledger">
      <div className="sheets">
        <Sheet title="Reality" note={`${ledger.reality.length} rows`}>
          {ledger.reality.map((row) => (
            <li key={row.id}>
              <span>{row.dish}</span>
              <span className="isle">{row.isle}</span>
              <b key={row.minutes} className="fresh">
                {row.minutes} min
              </b>
            </li>
          ))}
        </Sheet>
        <Sheet
          title="Your copy"
          note={own === 0 ? "0 rows of its own" : own === 1 ? "1 row of its own" : `${own} rows of its own`}
          copy
        >
          {copy.map((row) => (
            <li key={row.id} className={row.own ? "own" : "borrowed"}>
              <span>{row.dish}</span>
              <span className="isle">{row.isle}</span>
              <span className="step">
                <button
                  aria-label={`Promise ${row.dish} five minutes sooner`}
                  onClick={() => setLedger(write(ledger, row.id, -5))}
                >
                  −
                </button>
                <b>{row.minutes} min</b>
                <button
                  aria-label={`Promise ${row.dish} five minutes later`}
                  onClick={() => setLedger(write(ledger, row.id, 5))}
                >
                  +
                </button>
              </span>
            </li>
          ))}
        </Sheet>
      </div>
      {stuck.map((row) => (
        <p key={row.id} className="stuck" role="status">
          Both sides changed <b>{row.dish}</b>. Reality says {row.minutes} minutes, the copy says{" "}
          {ledger.written[row.id]!.minutes}.{" "}
          <button className="quiet" onClick={() => setLedger(settle(ledger, row.id, "reality"))}>
            Keep reality
          </button>{" "}
          <button className="quiet" onClick={() => setLedger(settle(ledger, row.id, "copy"))}>
            Use the copy
          </button>
        </p>
      ))}
      <div className="moves">
        <button
          className="go"
          disabled={own === 0 || stuck.length > 0}
          onClick={() => setLedger(merge(ledger))}
        >
          Make it real
        </button>
        <button className="go plain" onClick={live}>
          Let reality move
        </button>
        <p>
          {own === 0
            ? "Change a promise in the copy. Only that row gets written."
            : stuck.length
              ? "Settle this first. A merge is all or nothing."
              : "Everything else is still read straight from reality, so it can never go stale."}
        </p>
      </div>
    </div>
  );
}

function Sheet({
  title,
  note,
  copy,
  children,
}: {
  title: string;
  note: string;
  copy?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section className={copy ? "page copy" : "page"}>
      <header>
        <h3>{title}</h3>
        <p>{note}</p>
      </header>
      <ul>{children}</ul>
    </section>
  );
}
