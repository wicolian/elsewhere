import { clock, nameOf, type Day, type Thing, type Unkept } from "day-rules";
import { apart } from "../../../convex/phone/wording";
import type { Plan } from "../../live/types";
import { clamp, type Model, place } from "../../land/layout";

export function title(t: Thing) {
  if (t.title === "Swimming with Leo") return "Swim with Leo";
  if (t.title === "Birthday dinner for Jo") return "Jo’s birthday";
  return t.title;
}
export function difference(day: Day, t: Thing, was?: Thing) {
  if (t.state !== "on") return t.state === "off" ? "Off" : "Another day";
  if (!was) return "New";
  if (was.start !== t.start) return "Was " + clock(was.start);
  if (t.doer !== was.doer) return nameOf(day, t.doer);
  if (t.where !== was.where) return t.place === "home" ? "At home" : t.where;
  if (t.end !== was.end) return "Ends " + clock(t.end);
  const lost = was.with.find((k) => !t.with.includes(k));
  return lost ? "Without " + nameOf(day, lost) : "";
}

/** What no plan can do is said once, above them, and not in every row. */
export const canBeKept = ({ never }: Unkept) => !never;

/** Start with what sets the plan apart, using the same ordering as the text message. */
export function cost(day: Day, plan: Plan, plans: Plan[]) {
  if (plan.failed) return plan.problems[0] ?? "No repair found";
  if (plan.problems.length) return plan.problems[0];
  const missed = plan.unkept.find(canBeKept);
  if (missed) return missed.says;
  const deltas = apart(
    plan.changes,
    plans.map((p) => p.changes),
  );
  for (const d of deltas) {
    const t = day.things.find((t) => t.key === d.thing);
    if (!t || t.light) continue;
    const label = title(t);
    switch (d.kind) {
      case "moved":
        return label + " at " + clock(t.start);
      case "later":
        return label + " waits";
      case "dropped":
        return label + " is off";
      case "online":
        return label + " goes online";
      case "home":
        return label + " at home";
      case "handed":
        return nameOf(day, t.doer) + (t.doer === "you" ? " cover " : " covers ") + label;
      case "shortened":
        return label + " ends at " + clock(t.end);
    }
  }
  return deltas[0]?.says ?? "No changes";
}

/** Only move colliding labels. Each group stays centred over its real times. */
export function captions({ land, stops }: Model) {
  const vertical = !!land.angle;
  const gap = vertical ? 48 : Math.min(130, (land.w - 14) / Math.max(1, stops.length));
  const min = vertical ? 16 : gap * 0.5;
  const max = land.w - min;
  const labels = stops.map((pin) => {
    const { x, y } = place(land, pin.pos, pin.depth);
    return { x, y, pin, pos: vertical ? y - pin.height * 0.39 : x };
  });
  const groups: { from: number; count: number; mean: number }[] = [];
  labels.forEach((s, i) => {
    let b = { from: i, count: 1, mean: s.pos - i * gap };
    while (groups.length && groups.at(-1)!.mean > b.mean) {
      const a = groups.pop()!;
      b = {
        from: a.from,
        count: a.count + b.count,
        mean: (a.mean * a.count + b.mean * b.count) / (a.count + b.count),
      };
    }
    groups.push(b);
  });
  for (const b of groups)
    for (let i = b.from; i < b.from + b.count; i++)
      labels[i]!.pos = clamp(b.mean, min, max - (labels.length - 1) * gap) + i * gap;
  return { gap, labels };
}
