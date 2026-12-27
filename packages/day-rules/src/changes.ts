import { expectedBy, isStartAgreed, needsMoreTime, readyAt } from "./due.ts";
import { goesOnWithoutYou } from "./fixed.ts";
import { borrowing, isBorrowed, missing } from "./gear.ts";
import { cameFrom, originOf } from "./parts.ts";
import { driverOf, inThing } from "./problems.ts";
import { isLaterOne, laterOne } from "./rebook.ts";
import { HOME } from "./types.ts";
import type { Block, Day, Person, Thing } from "./types.ts";
import { agree, clock, doesThing, doThing, list, nameThing, personOf, upper, whoIn } from "./words.ts";

export type Change = {
  says: string;
  thing: string;
  kind:
    | "moved"
    | "shortened"
    | "handed"
    | "split"
    | "dropped"
    | "later"
    | "online"
    | "home"
    | "ride"
    | "added"
    | "back"
    | "changed";
};

/** The rows a caller has to write. The levers hand back the same object for a row they did not change. */
export function changedRows(before: Day, after: Day): { people: Person[]; things: Thing[]; blocks: Block[] } {
  const fresh = <T>(old: readonly T[], now: readonly T[]) => {
    const known = new Set(old);
    return now.filter((row) => !known.has(row));
  };
  return {
    people: fresh(before.people, after.people),
    things: fresh(before.things, after.things),
    blocks: fresh(before.blocks, after.blocks),
  };
}

/** What is different, one sentence a change, in the order of the day. */
export function changes(before: Day, after: Day): Change[] {
  const old = new Map(before.things.map((t) => [t.key, t]));
  const things = asOne(old, after.things);
  const cut = new Set(things.filter((t) => !old.has(t.key)).map((t) => cameFrom(before, t)?.key));
  const lent = loans(after, old, things);
  return things.flatMap((now) => {
    const was = old.get(now.key);
    if (was === now) return [];
    if (now.told && now.told !== was?.told) return [asTold(after, was, now)];
    // Thought of and called off again: it was never in their day.
    if (!was && now.state !== "on") return [];
    if (!was) return [fresh(after, now, cameFrom(before, now) !== undefined)];
    return [...(lent.get(now) ?? []), ...differences({ ...after, things }, was, now, cut.has(now.key))];
  });
}

/** Whoever thought of it said it in a sentence of their own, and that is better than one made of hours. */
function asTold(day: Day, was: Thing | undefined, now: Thing): Change {
  const kind = was ? (differences(day, was, now, false)[0]?.kind ?? "changed") : "added";
  return { kind, thing: now.key, says: now.told! };
}

/** You borrow a laptop once, for all there is to do on it. Said with the first of those. */
function loans(day: Day, old: ReadonlyMap<string, Thing>, things: readonly Thing[]): Map<Thing, Change[]> {
  const all = things.filter((now) => old.has(now.key) && isBorrowed(old.get(now.key)!, now)),
    whatFor = (now: Thing) => missing(old.get(now.key)!)!;
  return new Map(
    [...new Set(all.map(whatFor))].map((what) => {
      const [first, ...rest] = all.filter((now) => whatFor(now) === what),
        { doer, key } = first!,
        takes = `${whoIn(day, doer)} ${borrowing(what, doer === "you")}`;
      return [
        first!,
        [
          {
            kind: "changed",
            thing: key,
            says: upper(
              rest.length
                ? `${takes}.`
                : `${takes} ${doThing(first!) ? `to ${doThing(first!)}` : `for ${nameThing(first!)}`}.`,
            ),
          },
        ],
      ];
    }),
  );
}

/** In the order of the day. Two new parts that follow each other, with the same person at the same place, are one thing to whoever reads it. */
function asOne(old: ReadonlyMap<string, Thing>, things: readonly Thing[]): Thing[] {
  const joined: Thing[] = [];
  for (const thing of [...things].sort((a, b) => a.start - b.start)) {
    const at = joined.findIndex(
      (t) =>
        !old.has(thing.key) &&
        originOf(t.key) === originOf(thing.key) &&
        t.state === "on" &&
        thing.state === "on" &&
        t.end === thing.start &&
        t.doer === thing.doer &&
        t.where === thing.where,
    );
    if (at < 0) joined.push(thing);
    else joined[at] = { ...joined[at]!, end: thing.end };
  }
  return joined;
}

const from = (thing: Thing) => `from ${clock(thing.start)} to ${clock(thing.end)}`;

function fresh(day: Day, now: Thing, isPart: boolean): Change {
  if (isPart) return { kind: "split", thing: now.key, says: upper(`${doesThing(day, now)} ${from(now)}.`) };
  return {
    kind: "added",
    thing: now.key,
    says: upper(
      doThing(now)
        ? `${doesThing(day, now)} at ${clock(now.start)}.`
        : `${nameThing(now)} ${agree(now, "is")} new, at ${clock(now.start)}.`,
    ),
  };
}

function differences(day: Day, was: Thing, now: Thing, isPart: boolean): Change[] {
  const name = nameThing(now);
  const does = (verb: string) => `${name} ${agree(now, verb)}`;
  const one = (kind: Change["kind"], says: string): Change => ({ kind, thing: now.key, says: upper(says) });
  if (now.state !== was.state) {
    if (now.state === "off")
      return [
        one(
          "dropped",
          goesOnWithoutYou(now)
            ? `${whoIn(day, now.doer)} ${now.doer === "you" ? "miss" : "misses"} ${name}.`
            : `${does("is")} off today.`,
        ),
      ];
    if (now.state === "later") return [one("later", `${does("waits")} for another day.`)];
    if (was.state !== "on")
      return [
        one("back", `${does("is")} back on, at ${clock(now.start)}.`),
        // Its time has just been said.
        ...differences(
          day,
          { ...was, state: "on", start: now.start, end: now.start + was.end - was.start },
          now,
          isPart,
        ),
      ];
  }
  if (now.state !== "on") return [];

  const found: Change[] = [];
  if (isPart) found.push(one("split", `${doesThing(day, now)} ${from(now)}.`));
  else if (now.doer !== was.doer) {
    // Dad can't look after Leo in the morning, and does in the afternoon. Without the hours that sounds like the same thing.
    const hours = day.things.some(
      (t) => t !== now && t.state === "on" && originOf(t.key) === originOf(now.key),
    )
      ? ` ${from(now)}`
      : "";
    found.push(
      one(
        "handed",
        `${doesThing(day, now)}${hours}${was.doer ? ` instead of ${whoIn(day, was.doer)}` : ""}.`,
      ),
    );
  }
  if (isLaterOne(was, now))
    return [
      ...found,
      one(
        "moved",
        `${whoIn(day, now.doer)} ${now.doer === "you" ? "take" : "takes"} ${laterOne(now)}, at about ${clock(now.start)}.`,
      ),
    ];
  const endsAsBefore = now.start !== was.start && now.end === was.end && !isPart;
  if (needsMoreTime(was, now))
    found.push(
      one(
        "moved",
        `${does("is")} ${was.due!.begins ? "" : "done "}by ${clock(readyAt(now))} and not by ${clock(expectedBy(was))}.`,
      ),
    );
  else if (now.start !== was.start && !isStartAgreed(was))
    found.push(
      one(
        "moved",
        `${does("moves")} to ${clock(now.start)}${was.due ? `, still in time for ${clock(was.due.by)}` : ""}.`,
      ),
    );
  else if (now.start !== was.start)
    found.push(
      one(
        "moved",
        `${does("moves")} from ${clock(was.start)} to ${clock(now.start)}${endsAsBefore ? ` and still ${agree(now, "ends")} at ${clock(now.end)}` : ""}.`,
      ),
    );
  if (now.place === "online" && was.place !== "online") found.push(one("online", `${does("goes")} online.`));
  else if (now.where === HOME && was.where !== HOME) found.push(one("home", `${does("happens")} at home.`));
  else if (now.where !== was.where) found.push(one("changed", `${does("is")} at ${now.where} now.`));
  if (now.ride !== undefined && now.ride !== was.ride && now.ride !== "lost") {
    const who = whoIn(day, now.doer),
      goal = doThing(now) ?? name,
      driver = driverOf(day, now);
    found.push(
      one(
        "ride",
        driver
          ? `${whoIn(day, driver.key)} drives ${who} to ${goal}.`
          : `${who} ${now.doer === "you" ? "take" : "takes"} a taxi to ${goal}.`,
      ),
    );
  }
  if (!isPart && !endsAsBefore && !needsMoreTime(was, now) && now.end - now.start !== was.end - was.start)
    found.push(
      one(
        "shortened",
        `${now.end - now.start < was.end - was.start ? `${does("ends")} early` : `${does("runs")} longer`}, at ${clock(now.end)}.`,
      ),
    );
  const without = was.with.filter((p) => !inThing(now, p) && personOf(day, p)?.role !== "desk");
  if (without.length)
    found.push(one("changed", `${does("happens")} without ${list(without.map((p) => whoIn(day, p)))}.`));
  if (now.title !== was.title)
    found.push(one("changed", `${nameThing(was)} ${agree(was, "is")} called ${now.title} now.`));
  return found;
}
