import { clock, list, nameThing, type Day, type Thing } from "day-rules";
import { useMemo, useState } from "react";
import { arrange, bounds } from "../../land";
import { useTrack } from "../../land/Stage";
import { Care } from "./Care";
import { Signs, type Move } from "./Signs";
import { Ruler } from "./Ruler";
import { dimensions, useSize } from "./measure";

type Props = {
  day: Day;
  real?: Day;
  id: string;
  view: "day" | "plan" | "messages" | "phone" | "kept";
  minute?: number;
  walk?(minute: number): void;
  visitor?: number;
  open?: ReadonlyMap<string, string>;
  move?(next: Move): void;
  pick?(t: Thing): void;
  /** Somebody drags a building of a day that is not a plan. */
  stays?(): void;
};
export function Landscape({ id, view, day, real, minute, walk, visitor, open, move, pick, stays }: Props) {
  const [drag, setDrag] = useState<Move>();
  const box = useSize();
  const small = view === "phone" || view === "messages";
  const { width, height, land, vertical } = dimensions(
    view === "messages" ? Math.min(box.width, 980) : box.width,
    box.height,
    day.things.filter((t) => !t.light && (real || t.state === "on")).length,
    small,
    view === "plan",
  );
  const model = useMemo(
    () => arrange(land, day, { real, span: bounds(real ? [real, day] : [day]) }),
    [day, real, width, height],
  );
  const ref = useTrack({ model, id, view, drag, minute, visitor });
  return (
    <div className={"landscape" + (vertical ? " upright" : "") + (small ? " compact" : "")}>
      <div className="plot" ref={ref} style={{ width, height }}>
        {pick && !small && (
          <Signs
            model={model}
            open={open}
            pick={pick}
            drag={drag}
            setDrag={setDrag}
            move={move}
            stays={stays}
          />
        )}
        {view !== "messages" && <Ruler land={land} span={model.span} minute={minute} walk={walk} />}
      </div>
      {!small && <Care model={model} open={open} />}
    </div>
  );
}

export function Where({ day, minute }: { day: Day; minute: number }) {
  const places = new Map<string, string[]>();
  let free = "";
  for (const p of day.people.filter((p) => p.role !== "desk")) {
    const things = day.things.filter(
      (t) =>
        t.state === "on" &&
        t.start <= minute &&
        minute < t.end &&
        (t.doer === p.key || t.with.includes(p.key)),
    );
    const block = day.blocks.find((b) => b.who === p.key && b.from <= minute && minute < b.until);
    const place =
      (things.find((t) => !t.light) ?? things[0])?.where ??
      block?.where ??
      (block && !day.friend ? "Busy" : null);
    if (place) places.set(place, [...(places.get(place) ?? []), p.name]);
    // Between two stops of a day in their own words only they know where they are.
    else if (p.role === "you" && !day.friend) free = between(day, p.key, minute);
  }
  return (
    <div className="where" aria-live="polite">
      {free && (
        <span>
          <b>You</b> {free}
        </span>
      )}
      {Array.from(places, ([where, names]) => (
        <span key={where}>
          <b>{list(names)}</b> {locationLabel(where)}
        </span>
      ))}
    </div>
  );
}

/** You are somewhere at every minute, also when there is nothing you have to do. */
function between(day: Day, you: string, minute: number): string {
  const mine = day.things
    .filter((t) => t.state === "on" && (t.doer === you || t.with.includes(you)))
    .sort((a, b) => a.start - b.start);
  const next = mine.find((t) => t.start > minute),
    last = mine.findLast((t) => t.end <= minute);
  const isOut = (t?: Thing) => !!t && t.place !== "online" && t.where !== "Home";
  if (next && isOut(next) && next.where !== last?.where && next.start - minute <= day.travel)
    return "on the way to " + nameThing(next);
  if (last && isOut(last) && last.where !== next?.where && minute - last.end < day.travel)
    return "on the way home";
  // Between two things at one place nobody goes home first.
  const place =
    next && last && next.where === last.where && isOut(next) ? locationLabel(next.where) : "at home";
  return place + (next ? ", free until " + clock(next.start) : ", free");
}

export function locationLabel(where: string) {
  switch (where) {
    case "Online":
      return "online";
    case "Home":
      return "at home";
    case "Office":
      return "at work";
    case "Busy":
      return "busy";
    default:
      return "at " + where;
  }
}
