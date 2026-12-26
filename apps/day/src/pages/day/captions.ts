import {
  clock,
  doesThing,
  inside,
  list,
  nameOf,
  originOf,
  upper,
  type Day,
  type Thing,
  type Unkept,
} from "day-rules";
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
  if (t.ride !== was.ride && t.ride && t.ride !== "lost") {
    const driver = day.people.find(({ key }) => key === t.ride);
    return driver ? `${driver.name} drives` : "By taxi";
  }
  const lost = was.with.find((k) => !t.with.includes(k));
  return lost ? "Without " + nameOf(day, lost) : "";
}

/** What no plan can do is said once, above them, and not in every row. */
export const canBeKept = ({ never }: Unkept) => !never;

/** Your own people first, and then the dentist. */
const named = (day: Day, letters: Plan["letters"]) =>
  letters
    .map(({ to }) => day.people.find(({ key }) => key === to))
    .filter((person) => person !== undefined)
    .sort((a, b) => +(a.role === "desk") - +(b.role === "desk"))
    .map(({ name }) => inside(name));

/** Who has to say yes, in a word or two. */
export function askedIn(day: Day, { letters }: Plan): string {
  const names = named(
    day,
    letters.filter((l) => l.asks),
  );
  return names.length ? "Asks " + list(names) : "Asks nobody";
}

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
  // One line fits two of them, and two say more about a day than one.
  const says = briefly(day, deltas).slice(0, 2);
  return says.length ? inLine(says).join(", ") : (deltas[0]?.says ?? "No changes");
}

/** Every thing that changes in a few words. What is too small to say is left out. */
function briefly(day: Day, changes: Plan["changes"]): string[] {
  const says = new Map<string, string>(),
    rides = new Map<string, string[]>();
  for (const { kind, thing, says: full } of changes) {
    // "You take a taxi to the gym and to Leo’s school" is one thing to know, and not two.
    const [, way, goal] = (kind === "ride" && /^(.+?) to (.+)\.$/.exec(full)) || [];
    if (way && goal) {
      rides.set(way, [...(rides.get(way) ?? []), goal]);
      continue;
    }
    const t = day.things.find((t) => t.key === thing);
    const does = t && !t.light && brief(day, kind, t);
    if (!does) continue;
    // Later and online is one change of one thing: "Big pitch at 6 pm online".
    const label = title(t),
      before = says.get(thing);
    says.set(
      thing,
      before?.startsWith(label) && does.startsWith(label)
        ? before + does.slice(label.length)
        : (before ?? does),
    );
  }
  return [...says.values(), ...[...rides].map(([way, goals]) => `${way} to ${goals.join(" and to ")}`)];
}
function brief(day: Day, kind: Plan["changes"][number]["kind"], t: Thing): string | null {
  const label = title(t);
  switch (kind) {
    case "moved":
      return label + " at " + clock(t.start);
    case "later":
      return label + " another day";
    case "dropped":
      return label + " is off";
    case "online":
      return label + " online";
    case "home":
      return label + " at home";
    case "handed":
    case "split":
      return t.doer === "you"
        ? null
        : upper(doesThing(day, t)) + (kind === "split" ? " from " + clock(t.start) : "");
    case "shortened":
      return label + " ends at " + clock(t.end);
    default:
      return null;
  }
}

/** In the middle of a line "You" is not the start of anything. */
const inLine = (says: string[]) => says.map((one, i) => (i ? one.replace(/^You\b/, "you") : one));
const some = (words: string[], most: number) =>
  words.length > most ? [...words.slice(0, most), `${words.length - most} more`] : words;

/** Why this plan, in three lines that are there for every plan: what stays, what it costs, and who has to agree. */
export function reasons(real: Day, day: Day, plan: Plan): { label: string; says: string }[] {
  const touched = new Set(plan.changes.map(({ thing }) => originOf(thing)));
  const stays = real.things
    .filter((t) => t.state === "on" && !t.light && !touched.has(originOf(t.key)))
    .sort((a, b) => b.weight - a.weight || a.start - b.start)
    .map((t) => (t.weight === 3 ? `${title(t)} at ${clock(t.start)}` : title(t)));
  const care = day.things
    .filter((t) => t.light && t.state === "on" && t.doer && t.doer !== "you" && touched.has(originOf(t.key)))
    .map((t) => {
      const child = day.people.find((p) => p.role === "child" && t.with.includes(p.key));
      const what = child ? `has ${child.name}` : `covers ${title(t)}`;
      return `${nameOf(day, t.doer)} ${what} from ${clock(t.start)} to ${clock(t.end)}`;
    });
  const short = briefly(day, plan.changes);
  // Never a plan that is fixed without a word about how.
  const gives =
    care.length || short.length ? short : plan.changes.slice(0, 2).map(({ says }) => says.replace(/\.$/, ""));
  const asks = named(
    day,
    plan.letters.filter((l) => l.asks),
  );
  const tells = plan.letters.length - asks.length;
  return [
    { label: "Stays", says: stays.length ? list(some(stays, 3)) : "" },
    { label: "Changes", says: list(inLine(some([...care.slice(0, 1), ...gives, ...care.slice(1)], 5))) },
    {
      label: "Asks",
      says: asks.length
        ? list(asks).replace(/^t/, "T") + (tells ? `, and tells ${tells} more` : "")
        : tells
          ? `Nobody, and tells ${tells}`
          : "Nobody",
    },
  ].filter(({ says }) => says);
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
