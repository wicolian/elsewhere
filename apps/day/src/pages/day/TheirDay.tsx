import { clock, type Day } from "day-rules";
import { useMemo } from "react";
import type { Shown } from "../../../convex/shows";
import { arrange, Canvas, draw, hourPos, type Land } from "../../land";
import { Face } from "./Care";
import "./their-day.css";

/** Where the street lies in its box, in shares of the height. */
const landIn = (width: number, height: number): Land => ({
  ...{ x: width / 2, y: height * 0.6, w: width * 0.965 },
  ...{ u: Math.min(width / 9, height * 0.29), angle: 0 },
});
/** Every day is drawn from eight to ten, so that an hour is at the same place for everybody. */
const spanOf = (shows: Shown[]) => ({
  start: Math.min(480, ...shows.map(({ start, was }) => Math.floor(Math.min(start, was ?? start) / 60) * 60)),
  end: Math.max(1320, ...shows.map(({ end }) => Math.ceil(end / 60) * 60)),
});
/** From here on it matters how long it takes. */
const LONG = 90;

type Props = {
  shows: Shown[];
  /** which toy they are. A business has none: there it is you who comes */
  ink?: number | undefined;
  /** with the hours under it */
  big?: boolean;
  /** what they say no to loses its colour again */
  cant?: readonly string[];
};
/**
 * Somebody's own day, drained, and in colour only what changes for them. It holds nothing else of yours: they see this very
 * picture behind their link.
 */
export function TheirStrip({ shows, ink, big = false, cant = [] }: Props) {
  const day = useMemo(() => dayOf(shows, ink), [shows, ink]);
  const span = useMemo(() => spanOf(shows), [shows]);
  const refused = cant.join();
  const changed = useMemo(
    () => new Set(shows.map(({ thing }) => thing).filter((key) => !refused.split(",").includes(key))),
    [shows, refused],
  );
  const share = (minute: number) => {
    const land = landIn(1000, 290);
    return `${(hourPos({ ...land, u: big ? 78 : 50 }, span, minute) + 17.5) / 10}%`;
  };
  return (
    <div className={"their-strip" + (big ? " big" : "") + (changed.size ? "" : " refused")}>
      <Canvas
        paint={({ width, height, brush }) => {
          const land = landIn(width, height);
          const model = arrange(land, day, { real: day, span, changed, broken: new Set() });
          draw(brush, {
            ...{ model, land, progress: 1, breakage: 0, flood: 1, clock: 720, onWalk: false },
          });
          return false;
        }}
      />
      {shows
        .filter(({ on, start, end, thing }) => on && end - start >= LONG && changed.has(thing))
        .map(({ thing, start, end }) => (
          <i key={thing} style={{ left: share(start), right: `calc(100% - ${share(end)})` }} />
        ))}
      {big && (
        <div className="hours" aria-hidden="true">
          {[480, 720, 960, 1200].map((minute) => (
            <small key={minute} style={{ left: share(minute) }}>
              {clock(minute)}
            </small>
          ))}
        </div>
      )}
    </div>
  );
}

function dayOf(shows: Shown[], ink: number | undefined): Day {
  const doer = ink === undefined ? null : "them";
  const thing = ({ thing: key, what: title, place, start, end, on }: Shown): Day["things"][number] => ({
    ...{ key, title, place, where: title, start, end, doer, with: [], firm: [] },
    ...{ state: on ? "on" : "later", weight: 2, light: false, stuck: null },
  });
  return {
    ...{ minute: 0, travel: 0, wrong: null, blocks: [] },
    people: ink === undefined ? [] : [{ key: "them", name: "", role: "adult", side: "home", ink }],
    // Where it stood before is still there, without its colour.
    things: shows.flatMap((one) => [
      thing(one),
      ...(one.was === null
        ? []
        : [{ ...thing(one), key: `${one.thing} before`, start: one.was, end: one.was + 30, doer: null }]),
    ]),
  };
}

/** The same in words, a line for each. */
export const Changes = ({ shows }: { shows: Shown[] }) => (
  <ul className="their-changes">
    {shows.map(({ thing, what, how }) => (
      <li key={thing}>
        <b>{what}</b>
        <span>{how}</span>
      </li>
    ))}
  </ul>
);

const MOST = 2;
/** "Look after Leo 11 am to 6 pm, lunch at home": what changes for them, in one line. */
export function inShort(shows: Shown[]): string {
  const says = shows.map(({ what, how }, i) => `${i ? small(what) : what} ${isName(how) ? how : small(how)}`);
  const more = says.length - MOST;
  return more > 0 ? `${says.slice(0, MOST).join(", ")} and ${more} more` : says.join(", ");
}
const small = (says: string) => says.charAt(0).toLowerCase() + says.slice(1);
/** "Noor does it" */
const isName = (how: string) => how.endsWith(" does it") && !how.startsWith("Somebody");

/** The first thing a message says after hello: why. What it asks is in the picture. */
export function whyIn(text: string): string | null {
  const said = text.match(/[^.!?]+(?:[.!?](?!\s|$)[^.!?]*)*[.!?]*/g)?.map((one) => one.trim()) ?? [];
  // The date stands above it already.
  const rest = (/^(?:hi|hello|hey|dear)\b/i.test(said[0] ?? "") ? said.slice(1) : said).filter(
    (one) => !one.startsWith("This is about "),
  );
  const asks = rest.findIndex((one) => one.endsWith("?"));
  const why = rest.slice(0, Math.min(asks < 0 ? 1 : asks, MOST)).join(" ");
  return why && why.length <= 140 ? why : null;
}

/** Their toy, or the first letter of a business. */
export const Who = ({ name, ink }: { name: string; ink: number | undefined }) =>
  ink === undefined ? (
    <span className="initial" aria-hidden="true">
      {name.replace(/^the /i, "").charAt(0).toUpperCase()}
    </span>
  ) : (
    <Face ink={ink} />
  );
