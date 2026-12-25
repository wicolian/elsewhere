import type { Block, Day, Thing } from "../src/index.ts";

type Stay = { what: string; block: boolean; place: string; where: string };

/** Every time in a made up day is on this grid, so walking it in these steps misses nothing. */
const STEP = 5;

/**
 * The same promise as `problems`, written the slow and obvious way: walk every person through the day, step by step,
 * and look at where they have to be. Shares no code with the real one. Returns "kind: things" for everything that is wrong.
 */
export function slowProblems(day: Day): Set<string> {
  const wrong = new Set<string>();
  const role = (key: string | null) => day.people.find((p) => p.key === key)?.role;
  const coming = day.things.filter((t) => t.end > day.minute);
  for (const t of coming) {
    if (t.state !== "on") {
      if (t.firm.includes("today") || (childWaits(day, t) && !(t.state === "off" && t.stuck)))
        wrong.add(`nobody: ${t.key}`);
      continue;
    }
    if (role(t.doer) === undefined || role(t.doer) === "child") wrong.add(`nobody: ${t.key}`);
    if (t.stuck) wrong.add(`stuck: ${t.key}`);
  }

  // "You are at home right now" takes no time. Here it is the step that ends now.
  const isNow = (b: Block) => b.from === day.minute && b.until === day.minute;
  const blocks = day.blocks
    .filter((b) => b.until > day.minute || isNow(b))
    .map((b) => (isNow(b) ? { ...b, from: b.from - STEP } : b));
  const last = Math.max(0, ...day.things.map((t) => t.end), ...day.blocks.map((b) => b.until));
  for (const person of day.people) {
    const mine = coming.filter(
      (t) => t.state === "on" && (t.doer === person.key || t.with.includes(person.key)),
    );
    const steps: { things: Thing[]; stays: Stay[] }[] = [];
    for (let m = 0; m <= last; m += STEP) {
      const things = mine.filter((t) => t.start <= m && m < t.end);
      const stuckIn = blocks.filter((b) => b.who === person.key && b.from <= m && m < b.until);
      for (const t of things)
        for (const b of stuckIn)
          if (b.where === null || (t.place !== "online" && low(b.where) !== low(t.where)))
            wrong.add(`blocked: ${t.key} ${b.key}`);
      const stays = [
        ...things
          .filter((t) => t.place !== "online")
          .map((t) => ({ what: t.key, block: false, place: t.place as string, where: low(t.where) })),
        ...stuckIn
          .filter((b) => b.where !== null)
          .map((b) => ({ what: b.key, block: true, place: "any", where: low(b.where!) })),
      ];
      steps.push({ things, stays });
    }
    for (const [i, { things, stays }] of steps.entries()) {
      if (person.role !== "desk")
        for (const a of things)
          for (const b of things)
            if (a !== b && !together(a, b)) wrong.add(`clash: ${[a.key, b.key].sort()}`);
      // Wherever they are now, they can't be somewhere else before the trip is over.
      for (let later = i + 1; later <= i + day.travel / STEP && later < steps.length; later++) {
        for (const a of stays)
          for (const b of steps[later]!.stays) {
            if (samePlace(a, b) || (a.block && b.block)) continue;
            if (a.block || b.block)
              wrong.add(`travel: ${a.block ? `${b.what} ${a.what}` : `${a.what} ${b.what}`}`);
            else if (person.role !== "desk") wrong.add(`travel: ${[a.what, b.what].sort()}`);
          }
      }
    }
  }
  // Being in two places at once is one problem, not also a trip that takes too long.
  const trips = [...wrong].filter(
    (w) =>
      w.startsWith("travel") &&
      (wrong.has(w.replace("travel", "clash")) || wrong.has(w.replace("travel", "blocked"))),
  );
  for (const trip of trips) wrong.delete(trip);
  return new Set([...wrong].map((w) => w.replace(/ b\d+$/, "")));
}

const BRINGS = [
  "take",
  "taking",
  "bring",
  "bringing",
  "drop",
  "dropping",
  "pick",
  "picking",
  "get",
  "getting",
  "fetch",
  "fetching",
  "collect",
  "collecting",
  "drive",
  "driving",
  "walk",
  "walking",
];
const KIDS = ["kid", "kids", "child", "children", "baby", "twins"],
  CARE = ["school", "nursery", "kindergarten", "daycare", "childminder", "camp"];
/** Is a child standing somewhere, waiting for this? Then it happens today, at that hour, whatever the day forgot to say. Word by word, and not like the real one does it. */
export function childWaits(day: Day, { title }: Thing): boolean {
  const words = low(title)
      .split(/[^\p{L}'’-]+/u)
      .filter((w) => !["the", "my", "our", "up", "off", "and"].includes(w)),
    [first = "", second = "", third = ""] = words;
  const names = day.people.filter((p) => p.role === "child").map((p) => low(p.name).replace("the ", ""));
  const isChild = (w: string) => KIDS.includes(w) || names.includes(w),
    care = words.findIndex((w) => CARE.includes(w));
  if (["run", "pick-up", "drop-off", "pickup"].includes(words.at(-1)!) && (care >= 0 || words.length === 1))
    return words[0] !== "run";
  if (["look", "looking"].includes(first)) return second === "after" && isChild(third);
  if (["babysit", "mind", "watch"].includes(first)) return isChild(second) && words.length === 2;
  if (BRINGS.includes(first))
    return (
      (isChild(second) &&
        (words.length === 2 ||
          care > 1 ||
          /^(from|with|home)$/.test(third) ||
          (/^(pick|fetch|collect)/.test(first) && isChild(third)))) ||
      (/^(to|from|at)$/.test(second) && care === 2)
    );
  return isChild(first.replace(/['’]s$/, "")) && care > 0 && care === words.length - 1;
}

const low = (s: string) => s.toLowerCase();
const samePlace = (a: Stay, b: Stay) =>
  a.where === b.where &&
  (a.place === b.place || a.place === "any" || b.place === "any" || a.where === "home");
const together = (a: Thing, b: Thing) =>
  (a.light || b.light) &&
  (a.place === "online" ||
    b.place === "online" ||
    (low(a.where) === low(b.where) && (a.place === b.place || low(a.where) === "home")));
