import { clock, canDoNothing, inside, nameOf, originOf, type Day, type Thing } from "day-rules";
import { hourPos, type Model } from "../../land";
import { title } from "./captions";

const early = (a: Thing, b: Thing) => a.start - b.start;

/** People of a day are the first five toys. */
export function Face({ ink = 0, toy = ink % 5 }: { ink?: number; toy?: number }) {
  return (
    <span aria-hidden="true" className="face" style={{ backgroundImage: `url(/toys/person${toy}.webp)` }} />
  );
}

type Props = {
  model: Model;
  row?: boolean;
  /** Only what is different from this day. */
  than?: Day | undefined;
  /** What still needs a yes, and whose. */
  open?: ReadonlyMap<string, string> | undefined;
  /** Say what each building is that is not what it was. Two houses look alike. */
  names?: boolean;
};
/** Closer to the last one than this, and two names would run into each other. */
const APART = 96;
export function Care({ model, row = false, than, open, names = false }: Props) {
  const { day, land, span, care, stops } = model;
  const who = (t: Thing) => day.people.find((p) => p.key === t.doer);
  const child = (t: Thing) => day.people.find((p) => p.role === "child" && t.with.includes(p.key));
  const x = (m: number) => hourPos(land, span, m);
  const unavailable = (t: Thing) =>
    !model.copy &&
    day.blocks.some((b) => b.who === t.doer && canDoNothing(b) && b.from < t.end && b.until > t.start);
  // Two adjoining shifts with the same person are one uninterrupted visit.
  const together = (things: Thing[]) => {
    const visits: Thing[] = [];
    for (const t of things) {
      const last = visits.at(-1);
      if (
        last &&
        last.end === t.start &&
        last.doer === t.doer &&
        last.where === t.where &&
        last.title === t.title &&
        unavailable(last) === unavailable(t) &&
        last.with.length === t.with.length &&
        last.with.every((k) => t.with.includes(k))
      ) {
        last.end = t.end;
      } else visits.push({ ...t });
    }
    return visits;
  };
  if (row) {
    // "The cafe closes early": the same hands, and other hours.
    const isMoved = (t: Thing) => {
      const was = model.real?.things.find((b) => b.key === t.key);
      return (
        !!was &&
        was.doer === t.doer &&
        (was.start !== t.start || was.end !== t.end) &&
        !care.some((o) => o.key !== t.key && originOf(o.key) === originOf(t.key))
      );
    };
    const shifts = together(
      care.filter(
        (t) =>
          who(t) &&
          (isMoved(t) ||
            (model.real?.things.find((b) => b.key === t.key)?.doer !== t.doer &&
              (t.doer !== "you" || model.real?.things.some((b) => originOf(b.key) === originOf(t.key))))),
      ),
    );
    const there = than ? together(than.things.filter((t) => t.light && t.state === "on").sort(early)) : [];
    const isThere = (t: Thing) =>
      there.some(
        (o) => o.doer === t.doer && Math.abs(o.start - t.start) < 30 && Math.abs(o.end - t.end) < 30,
      );
    const top = land.y + land.u * 0.988;
    const above = (p: (typeof stops)[number]) => land.y - p.height - land.u * 0.42;
    let last = -APART;
    const named = !names
      ? []
      : stops.filter((p) => {
          // Over the tallest one there are words already.
          const fits = p.paint && p.t.state === "on" && above(p) > 0 && p.pos - last >= APART;
          if (fits) last = p.pos;
          return fits;
        });
    // Two things side by side that both went to another day need the words once.
    let words = -APART;
    const gone = stops.filter((p) => {
      const fits = p.t.state !== "on" && p.paint && p.pos - words >= APART;
      if (fits) words = p.pos;
      return fits;
    });
    const helped = stops.filter((p) => p.t.state === "on" && p.paint && p.t.doer && p.t.doer !== "you");
    return (
      <>
        {shifts
          .filter((t) => !isThere(t))
          .map((t) => {
            const actor = who(t)!;
            return (
              <span
                key={t.key}
                className={"shift" + (t.doer === "you" ? " self" : "")}
                style={{ top, left: x(t.start), width: x(t.end) - x(t.start) }}
              >
                <span>
                  <Face ink={actor.ink} />
                  {isMoved(t) && !child(t) ? `${t.title}, ${clock(t.start)} to ${clock(t.end)}` : actor.name}
                  {child(t) && (shifts.length === 1 || x(t.end) - x(t.start) > 99)
                    ? " with " + inside(child(t)!.name)
                    : ""}
                </span>
              </span>
            );
          })}
        {named.map((p) => (
          <span key={p.t.key} className="handed" style={{ left: p.pos, top: above(p) }}>
            {title(p.t)}
          </span>
        ))}
        {gone.map((p) => (
          <span key={p.t.key} className="handed gone" style={{ left: p.pos, top: above(p) }}>
            {p.t.state === "off" ? "Off" : "Another day"}
          </span>
        ))}
        {helped
          // The same person twice in a row, close by: their name once.
          .filter((p, i) => p.t.doer !== helped[i - 1]?.t.doer || p.pos - helped[i - 1]!.pos >= APART)
          .map((p) => (
            <span
              key={p.t.key}
              className={
                "handed" +
                (shifts.some((t) => x(t.start) - 31 < p.pos && p.pos < x(t.end) + 31) ? " double" : "")
              }
              style={{ left: p.pos, top }}
            >
              {nameOf(day, p.t.doer)}
            </span>
          ))}
      </>
    );
  }
  if (!care.length) return null;
  const first = care[0]!;
  return (
    <div className="care">
      <strong>{child(first)?.name ? "Who stays with " + inside(child(first)!.name) : first.title}</strong>
      <div>
        {together(care).map((t) => (
          <span key={t.key} className={unavailable(t) ? "unavailable" : ""}>
            <b>{who(t)?.name ?? "Nobody"}</b> {clock(t.start).replace(/ [ap]m/, "")} to{" "}
            {clock(t.end).replace(/ [ap]m/, "")}
            {t.doer !== "you" && open?.has(t.key) && ", if they say yes"}
          </span>
        ))}
      </div>
    </div>
  );
}
