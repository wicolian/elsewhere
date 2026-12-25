import { clock, nameOf, type Thing } from "day-rules";
import { hourPos, type Model } from "../../land";

export function Face({ ink }: { ink: number }) {
  return (
    <span
      aria-hidden="true"
      className="face"
      style={{ backgroundImage: `url(/toys/person${ink % 5}.webp)` }}
    />
  );
}

export function Care({ model, row = false }: { model: Model; row?: boolean }) {
  const { day, land, span, care, stops } = model;
  const who = (t: Thing) => day.people.find((p) => p.key === t.doer);
  const child = (t: Thing) => day.people.find((p) => p.role === "child" && t.with.includes(p.key));
  const x = (m: number) => hourPos(land, span, m);
  if (row) {
    const shifts = care.filter(
      (t) =>
        who(t) &&
        model.real?.things.find((b) => b.key === t.key)?.doer !== t.doer &&
        (t.doer !== "you" || model.real?.things.some((b) => b.key === t.key)),
    );
    const top = land.y + land.u * 0.988;
    return (
      <>
        {shifts.map((t) => {
          const actor = who(t)!;
          return (
            <span
              key={t.key}
              className={"shift" + (t.doer === "you" ? " self" : "")}
              style={{ top, left: x(t.start), width: x(t.end) - x(t.start) }}
            >
              <span>
                <Face ink={actor.ink} />
                {actor.name}
                {child(t) && (shifts.length === 1 || x(t.end) - x(t.start) > 99)
                  ? " with " + child(t)!.name
                  : ""}
              </span>
            </span>
          );
        })}
        {stops
          .filter((p) => p.t.state === "on" && p.paint && p.t.doer && p.t.doer !== "you")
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
      <strong>{child(first)?.name ? child(first)!.name + " at home" : first.title}</strong>
      <div>
        {care.map((t) => (
          <span
            key={t.key}
            className={
              !model.copy &&
              day.blocks.some(
                (b) => b.who === t.doer && b.where === null && b.from < t.end && b.until > t.start,
              )
                ? "unavailable"
                : ""
            }
          >
            <b>{who(t)?.name ?? "Nobody"}</b> {clock(t.start).replace(/ [ap]m/, "")} to{" "}
            {clock(t.end).replace(/ [ap]m/, "")}
          </span>
        ))}
      </div>
    </div>
  );
}
