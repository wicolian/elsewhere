import { clock, nameOf, type Day } from "day-rules";

type Props = { day: Day; end: number; you: number; go(minute: number): void };

/** Drag yourself along the road and hear what you would be doing. */
export function Walk({ day, end, you, go }: Props) {
  const here = day.things.filter((thing) => thing.state === "on" && thing.start <= you && you < thing.end);
  const yours = here.filter((thing) => thing.doer === "you");
  const others = here.filter((thing) => thing.doer !== "you" && thing.doer !== null);
  const next = day.things
    .filter((thing) => thing.state === "on" && thing.doer === "you" && thing.start > you)
    .sort((a, b) => a.start - b.start)[0];
  return (
    <div className="walk">
      <label>
        <span>
          <b>{clock(you)}</b>{" "}
          {yours.length
            ? yours.map((thing) => thing.title).join(", ")
            : next
              ? `Free until ${clock(next.start)}`
              : "Free for the rest of the day"}
          {others.map((thing) => (
            <i key={thing.key}>
              {nameOf(day, thing.doer)}: {thing.title}
            </i>
          ))}
        </span>
        <input
          type="range"
          min={day.minute}
          max={end}
          step={5}
          value={you}
          onChange={(event) => go(Number(event.target.value))}
          aria-label="Walk through this day"
          aria-valuetext={clock(you)}
        />
      </label>
    </div>
  );
}
