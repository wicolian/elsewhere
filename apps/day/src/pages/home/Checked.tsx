import { SAMPLES, clock, problems, type Day } from "day-rules";
import { useMemo, useState } from "react";
import { Link } from "wouter";
import { viewOf } from "../../town/view";
import { Pins, thingPins } from "../../ui/Pins";
import { TownPrint } from "../../ui/TownPrint";
import { MEASURED } from "./measured";

const { day: DAY } = SAMPLES[0]!;
const PITCH = DAY.things.find((thing) => thing.key === "pitch")!;
const at = (start: number): Day => ({
  ...DAY,
  things: DAY.things.map((thing) =>
    thing === PITCH ? { ...thing, start, end: start + PITCH.end - PITCH.start } : thing,
  ),
});

/** The checker, in your own hands: put the pitch where it cannot be and the road breaks under it. */
export function Checked() {
  const [start, setStart] = useState(PITCH.start);
  const day = useMemo(() => at(start), [start]);
  const found = useMemo(() => problems(day), [day]);
  const view = useMemo(() => viewOf(day, { found }), [day, found]);
  return (
    <section className="part checked">
      <div className="look">
        <TownPrint
          id="checked"
          view={view}
          className="town"
          label="A day with a big pitch in it. The road breaks where the pitch does not fit."
        >
          <Pins print="checked" pins={thingPins(day, new Set(found.flatMap((problem) => problem.things)))} />
        </TownPrint>
        <div className="walk">
          <label>
            <span>
              <b>{clock(start)}</b> Big pitch
            </span>
            <input
              type="range"
              min={9 * 60}
              max={20 * 60}
              step={15}
              value={start}
              onChange={(event) => setStart(Number(event.target.value))}
              aria-label="Move the big pitch"
              aria-valuetext={clock(start)}
            />
          </label>
        </div>
      </div>
      <div className="words">
        <h2>Nobody marks their own work.</h2>
        <p>
          An AI will happily put you in two places at once. So plain code checks every plan, whoever made it:
          the clock, the travel, who is free, who has to be there. A day with a hole in it cannot be picked.
        </p>
        <p className={found.length ? "verdict no" : "verdict"} role="status">
          {found[0]?.says ?? "This day works. Move the pitch and see."}
        </p>
        <p className="tally">
          <b>
            {MEASURED.saved} of {MEASURED.possible} days hold
          </b>
          When an AI gets stuck, plain rules finish its day. We broke {MEASURED.days.toLocaleString("en-US")}{" "}
          made-up days to test those rules. Nobody could save {MEASURED.days - MEASURED.possible} of them. On{" "}
          {MEASURED.saved} of the rest, all eight plans hold. A second checker says so, and it shares no code
          with the rules. <Link href="/docs/numbers">See how we measured</Link>
        </p>
      </div>
    </section>
  );
}
