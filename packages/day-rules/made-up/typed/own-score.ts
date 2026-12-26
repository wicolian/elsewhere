import { applyShock, changes, nameOf, plan, problems, read, TEMPERS, whatFor } from "../../src/index.ts";
import type { Day, Thing } from "../../src/index.ts";
import type { OwnDay } from "./own.ts";

/** Reading and plans are held against what was written down each by itself. A day with nothing in `misread` was read right. */
export type OwnScore = { misread: string[]; misplanned: string[]; day: Day; says: string[] };

const minutes = (time: string) => Number(time.split(":")[0]) * 60 + Number(time.split(":")[1]);
const clock = (at: number) => `${Math.floor(at / 60)}:${String(at % 60).padStart(2, "0")}`;
const plain = (said: string) => said.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, "");

/** Reads a day the way the page does, and holds it, and all eight plans that come of it, against what was written down. */
export function scoreOwn(own: OwnDay): OwnScore {
  const { text, now = "7:00", things, breaks = [], maybe = [], asks } = own;
  const minute = minutes(now),
    reading = read(text, { minute });
  const day = reading.shock ? applyShock(reading.day, reading.shock) : reading.day,
    blank = {
      ...reading.day,
      ...{ things: [], blocks: [] },
      people: reading.day.people.filter(({ role }) => role === "you"),
    };
  const misread: string[] = [],
    isAbout = (thing: Thing, name: string) => {
      const all = [thing.title, thing.where, ...thing.with.map((key) => nameOf(day, key))].join(" ");
      return name.split(" ").every((word) => all.toLowerCase().includes(word));
    };

  const left = whole(day.things);
  for (const fact of things) {
    const [when = "", ...rest] = fact.replace("?", "").split(" "),
      name = rest.join(" ");
    const hit = left.find(
      (one) =>
        isAbout(one, name) &&
        when.split("|").some((either) => {
          const [start, end] = either.split("-");
          return either === "~" || (one.start === minutes(start!) && (!end || one.end === minutes(end)));
        }),
    );
    if (hit) left.splice(left.indexOf(hit), 1);
    else if (!fact.startsWith("?")) misread.push(`no ${fact}`);
  }
  for (const one of left) misread.push(`made up ${clock(one.start)} ${one.title}`);

  const asked = [
    // As the page does: what somebody comes to mend is no question.
    ...reading.unsure.flatMap(({ kind, says, from, to }) =>
      kind === "left out" && !reading.troubles.some((one) => one.comes && one.from < to && one.to > from)
        ? [says]
        : [],
    ),
    ...[whatFor(blank, text)?.says ?? []].flat(),
  ];
  if (!asks) misread.push(...asked.map((says) => `asks: ${says}`));
  const red = new Set(problems(day).flatMap((one) => one.things));
  for (const name of breaks)
    if (!day.things.some((one) => red.has(one.key) && isAbout(one, name)))
      misread.push(`${name} is said to work`);
  for (const one of day.things)
    if (red.has(one.key) && ![...breaks, ...maybe].some((name) => isAbout(one, name)))
      misread.push(`${one.title} is said to be broken`);
  const told = (day.wrong ?? "").split(/(?<=[.!?])\s+/).map(plain);
  if (new Set(told).size < told.length) misread.push(`says it twice: ${day.wrong}`);

  return { misread, ...planned(own, day, isAbout), day };
}

function planned(
  { now = "7:00", things, never = [], holds = [], stays = [], way = [], few }: OwnDay,
  day: Day,
  isAbout: (thing: Thing, name: string) => boolean,
): Pick<OwnScore, "misplanned" | "says"> {
  const misplanned = new Set<string>(),
    says: string[] = [];
  let least = Infinity;
  for (const { key } of TEMPERS) {
    const after = plan(day, key).day,
      on = whole(after.things.filter(({ state }) => state === "on"));
    const miss = (what: string) => misplanned.add(`${key}: ${what}`);
    const does = changes(day, after);
    least = Math.min(least, new Set(does.map(({ thing }) => thing)).size);
    says.push(`${key}: ${does.map((one) => one.says).join(" ")}`);
    for (const one of problems(after, day)) miss(`still broken, ${one.says}`);

    for (const hold of holds) {
      const [when = "", ...rest] = hold.split(" "),
        [start, end] = when.split("-").map(minutes);
      const theirs = on.filter((one) => isAbout(one, rest.join(" ")));
      if (!theirs.some((one) => one.start === start && one.end === end)) miss(`does not keep ${hold}`);
    }
    for (const stay of stays) {
      const words = stay.split(" "),
        most = Number(words.pop()),
        name = words.join(" "),
        was = whole(day.things).filter((one) => isAbout(one, name));
      const isKept = (one: Thing) =>
        after.things.some(
          (is) => is.key === one.key && is.state === "on" && Math.abs(is.start - one.start) <= most,
        );
      if (!was.length || !was.some(isKept)) miss(`does not keep ${stay}`);
    }
    for (const name of way)
      for (const one of on)
        if (isAbout(one, name) && one.doer === "you" && one.place !== "online" && one.where !== "Home")
          if (one.ride === undefined || one.ride === "lost") miss(`no word on how you get to ${one.title}`);
    for (const limit of never) {
      const [, where = "", side, at = ""] = /^(.+) ([<>])(\S+)$/.exec(limit)!;
      for (const one of on)
        if (
          one.end > minutes(now) &&
          (one.doer === "you" || one.with.includes("you")) &&
          (isAbout(one, where) || (where === "out" && one.place !== "online" && one.where !== "Home")) &&
          one.place !== "online" &&
          (side === "<" ? one.start < minutes(at) : one.end > minutes(at))
        )
          miss(`has ${one.title} at ${clock(one.start)}, and it says ${limit}`);
    }
  }
  if (few !== undefined && least > few) misplanned.add(`the smallest plan changes ${least} things`);
  // What is not on the day cannot be planned either.
  if (!day.things.length || !things.length) misplanned.add("there is no day");
  return { misplanned: [...misplanned], says };
}

/** Work that is cut around lunch, or that two people share, is still one thing. */
function whole(things: readonly Thing[]): Thing[] {
  const all: Thing[] = [];
  for (const thing of things.toSorted((a, b) => a.start - b.start)) {
    const i = all.findIndex(
      ({ title, end }) =>
        title === thing.title &&
        (end === thing.start || things.some((one) => one.start >= end && one.end <= thing.start)),
    );
    if (i >= 0) all[i] = { ...all[i]!, end: thing.end };
    else all.push(thing);
  }
  return all;
}
