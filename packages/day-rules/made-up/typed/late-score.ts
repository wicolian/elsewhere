import { applyShock, nameOf, plan, problems, read, TEMPERS, whatFor } from "../../src/index.ts";
import type { Day, Thing } from "../../src/index.ts";
import type { LateDay } from "./late.ts";

/** right: as written down. asked: not as written down, and the page asks. wrong: neither. */
export type LateScore = {
  verdict: "right" | "asked" | "wrong";
  misses: string[];
  falselyWell: boolean;
  day: Day;
};

const minutes = (time: string) => Number(time.split(":")[0]) * 60 + Number(time.split(":")[1]);
const clock = (at: number) => `${Math.floor(at / 60)}:${String(at % 60).padStart(2, "0")}`;

/** Reads a day the way the page does, and holds it, and every plan that comes of it, against what was written down. */
export function scoreLate({
  text,
  now = "7:00",
  things,
  breaks = [],
  maybe = [],
  never = [],
  asks,
}: LateDay): LateScore {
  const minute = minutes(now),
    reading = read(text, { minute });
  const day = reading.shock ? applyShock(reading.day, reading.shock) : reading.day,
    found = problems(day),
    blank = {
      ...reading.day,
      things: [],
      blocks: [],
      people: reading.day.people.filter(({ role }) => role === "you"),
    },
    isAsked = reading.unsure.some(({ kind }) => kind === "left out") || whatFor(blank, text) !== null;
  const misses: string[] = [];
  const named = (thing: Thing) =>
    [thing.title, thing.where, ...thing.with.map((key) => nameOf(day, key))].join(" ").toLowerCase();
  const isAbout = (thing: Thing, name: string) =>
    name.split(" ").every((word) => named(thing).includes(word));

  const left = whole(day.things);
  for (const fact of things) {
    const [when = "", ...rest] = fact.split(" "),
      name = rest.join(" "),
      [start, end] = when.split("-");
    const hit = left.find(
      (one) =>
        isAbout(one, name) &&
        (when === "~" || (one.start === minutes(start!) && (!end || one.end === minutes(end)))),
    );
    if (hit) left.splice(left.indexOf(hit), 1);
    else misses.push(`no ${fact}`);
  }
  for (const one of left)
    if (!maybe.some((name) => isAbout(one, name))) misses.push(`made up ${clock(one.start)} ${one.title}`);

  const hit = new Set(found.flatMap((one) => one.things));
  const red = day.things.filter(({ key }) => hit.has(key));
  const canAsk = asks && isAsked;
  if (!canAsk) {
    for (const name of breaks)
      if (!red.some((one) => isAbout(one, name))) misses.push(`${name} is said to work`);
    if (asks && !breaks.length) misses.push("does not ask");
  }
  for (const one of red)
    if (![...breaks, ...maybe].some((name) => isAbout(one, name)))
      misses.push(`${one.title} is said to be broken`);

  if (!canAsk)
    for (const { key } of TEMPERS) {
      const made = plan(day, key).day;
      for (const limit of never) {
        const [, where = "", side, at = ""] = /^(.+) ([<>])(\S+)$/.exec(limit)!;
        const bad = made.things.find(
          (one) =>
            one.state === "on" &&
            one.end > minute &&
            (one.doer === "you" || one.with.includes("you")) &&
            (where === "me" ||
              (one.place !== "online" && one.where !== "Home" && (where === "out" || isAbout(one, where)))) &&
            (side === "<" ? one.start < minutes(at) : one.end > minutes(at)),
        );
        if (bad) misses.push(`${key} has ${bad.title} at ${clock(bad.start)}, and it says ${limit}`);
      }
    }
  const isTrouble = breaks.length > 0 || !!asks;
  return {
    verdict: !misses.length ? "right" : isAsked ? "asked" : "wrong",
    misses,
    falselyWell: isTrouble && !found.length && !isAsked,
    day,
  };
}

/** Work that is cut around lunch is still one thing. */
function whole(things: readonly Thing[]): Thing[] {
  const all: Thing[] = [];
  for (const thing of things) {
    const i = all.findIndex(({ title }) => title === thing.title);
    if (i >= 0 && things.some((one) => one.start >= all[i]!.end && one.end <= thing.start))
      all[i] = { ...all[i]!, end: thing.end };
    else all.push(thing);
  }
  return all;
}
