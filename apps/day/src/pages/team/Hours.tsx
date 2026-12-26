import { clock } from "day-rules";

export type Bar = {
  key: string;
  from: number;
  until: number;
  title: string | null;
  kind: "was" | "new" | "bad";
};
export type Row = {
  key: string;
  name: string;
  ink: number;
  out: boolean;
  bars: Bar[]; /** Said in place of a day. */
  note?: string;
};
type Props = {
  rows: Row[];
  from: number;
  until: number;
  minute: number;
  walk(minute: number): void;
  play?: { on: boolean; press(): void };
};

/** Everybody's day under each other, and one hand to move through all of them. */
export function Hours({ rows, from, until, minute, walk, play }: Props) {
  const at = (m: number) => `${((Math.min(until, Math.max(from, m)) - from) * 100) / (until - from)}%`;
  const hours = Array.from({ length: Math.floor((until - from) / 60) + 1 }, (_, i) => from + i * 60);
  return (
    <section className="hours" aria-label="Everybody's day">
      <div className="hours-clock">
        <time>{clock(minute)}</time>
        {play && (
          <button type="button" className="quiet" onClick={play.press}>
            {play.on ? "Stop" : "Play the day"}
          </button>
        )}
      </div>
      <div className="hours-grid" style={{ "--rows": rows.length } as object}>
        {rows.map(({ key, name, ink, out, bars, note }) => (
          <div className={"hours-row" + (out ? " out" : "")} key={key}>
            <b>{name}</b>
            <ul aria-label={`${name}'s day`}>
              {bars.map((bar) => {
                const says = `${bar.title ?? "Busy"}, ${clock(bar.from)} to ${clock(bar.until)}`;
                return (
                  <li
                    key={bar.key}
                    className={`bar ink${ink % 7} ${bar.kind}`}
                    title={says}
                    style={{ left: at(bar.from), right: `calc(100% - ${at(bar.until)})` }}
                  >
                    <span className="unseen">{says}</span>
                  </li>
                );
              })}
            </ul>
            {note && <small>{note}</small>}
          </div>
        ))}
        <div className="hours-track">
          <div className="hand" style={{ left: at(minute) }} />
          {hours.map((m, i) => (
            <span aria-hidden="true" key={m} className={i % 2 ? "half" : ""} style={{ left: at(m) }}>
              {clock(m) === "noon" ? "12" : clock(m).split(" ")[0]}
            </span>
          ))}
          <input
            type="range"
            aria-label="Walk through this day"
            aria-valuetext={clock(minute)}
            min={from}
            max={until}
            step="5"
            value={minute}
            onChange={(event) => walk(+event.currentTarget.value)}
          />
        </div>
      </div>
    </section>
  );
}
