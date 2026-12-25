import { clock, type Day, type Thing } from "day-rules";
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
  move?(next: Move): void;
  pick?(t: Thing): void;
};
export function Landscape({ id, view, day, real, minute, walk, visitor, move, pick }: Props) {
  const [drag, setDrag] = useState<Move>();
  const box = useSize();
  const small = view === "phone" || view === "messages";
  const { width, height, land, vertical } = dimensions(
    view === "messages" ? Math.min(box.width, 980) : box.width,
    box.height,
    day.things.filter((t) => !t.light && (real || t.state === "on")).length,
    small,
  );
  const model = useMemo(
    () => arrange(land, day, { real, span: bounds(real ? [real, day] : [day]) }),
    [day, real, width, height],
  );
  const ref = useTrack({ model, id, view, drag, minute, visitor });
  return (
    <div className={"landscape" + (vertical ? " upright" : "") + (small ? " compact" : "")}>
      <div className="plot" ref={ref} style={{ width, height }}>
        {pick && !small && <Signs model={model} pick={pick} drag={drag} setDrag={setDrag} move={move} />}
        {view !== "messages" && <Ruler land={land} span={model.span} minute={minute} walk={walk} />}
      </div>
      {!small && <Care model={model} />}
    </div>
  );
}

export function Where({ day, minute }: { day: Day; minute: number }) {
  const places = new Map<string, string[]>();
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
      (things.find((t) => !t.light) ?? things[0])?.where ?? block?.where ?? (block ? "Busy" : null);
    if (place) places.set(place, [...(places.get(place) ?? []), p.name]);
  }
  return (
    <div className="where" aria-live="polite">
      {!places.size
        ? "No plans at " + clock(minute)
        : Array.from(places, ([where, names]) => (
            <span key={where}>
              <b>{names.join(" & ")}</b>{" "}
              {where === "Online"
                ? "online"
                : where === "Busy"
                  ? "busy"
                  : where === "Office"
                    ? "at work"
                    : where === "Home"
                      ? "at home"
                      : "at " + where}
            </span>
          ))}
    </div>
  );
}
