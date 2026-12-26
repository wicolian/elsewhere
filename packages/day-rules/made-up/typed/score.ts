import { isFixed } from "../../src/fixed.ts";
import { problems } from "../../src/index.ts";
import type { Day, Thing } from "../../src/index.ts";
import type { TypedDay } from "./days.ts";

/** What somebody sees after typing a day: the day, every question and remark, and whether the screen says that it works. */
export type Seen = { day: Day; says: string[]; saysItWorks: boolean };
/** right: as written down. asked: not there, and the screen asks about it. wrong: neither. invented: nobody said that. */
export type Score = {
  right: number;
  asked: string[];
  wrong: string[];
  invented: string[];
  falselyWell: boolean;
};

const minutes = (time: string) => Number(time.split(":")[0]) * 60 + Number(time.split(":")[1]);
const clock = (at: number) => `${Math.floor(at / 60)}:${String(at % 60).padStart(2, "0")}`;
const NEAR = 30;

export function scoreOf(typed: TypedDay, { day, says, saysItWorks }: Seen): Score {
  const score: Score = { right: 0, asked: [], wrong: [], invented: [], falselyWell: false };
  const said = says.join(" ").toLowerCase(),
    text = `${typed.text} ${typed.trouble ?? ""}`.toLowerCase(),
    now = minutes(typed.now ?? "7:00");
  const count = (fact: string, name: string, isRight: boolean) => {
    if (isRight) score.right++;
    else if (name.split(" ").some((word) => word.length > 2 && said.includes(word))) score.asked.push(fact);
    else score.wrong.push(fact);
  };
  const nameOf = (key: string | null) => day.people.find((one) => one.key === key)?.name ?? "";
  const named = (thing: Thing) =>
    [thing.title, thing.where, ...[thing.doer, ...thing.with].map(nameOf)].join(" ").toLowerCase();
  const isAbout = (thing: Thing, name: string) =>
    name.split(" ").every((word) => named(thing).includes(word));

  const left = whole(day.things);
  const take = (thing: Thing | undefined) => void (thing && left.splice(left.indexOf(thing), 1));
  const troubled = new Set(
    problems(day).flatMap(({ kind, things }) => (kind === "stuck" || kind === "blocked" ? things : [])),
  );

  for (const fact of typed.things) {
    const [when = "", ...words] = fact.split(" ");
    const name = words.join(" "),
      same = left.filter((thing) => isAbout(thing, name)),
      exact = same.find((thing) => fits(thing, when));
    count(fact, name, exact !== undefined);
    take(exact ?? same[0]);
  }
  const all = whole(day.things),
    explained = new Set<string>();
  for (const fact of typed.then ?? []) {
    const [what, ...words] = fact.split(" ");
    const span = /\d/.test(words.at(-1) ?? "") ? words.pop()!.split("-").map(minutes) : [now];
    const [from = now, until = from] = span,
      name = words.join(" "),
      about = all.filter((thing) => isAbout(thing, name));
    const covers = (one: { start: number; end: number }) =>
      one.start <= from + NEAR && one.end >= until - NEAR && one.end > from;
    if (what === "slower") {
      count(fact, "way takes", day.travel >= 25);
    } else if (what === "stuck") {
      const hit = about.find(
        (thing) => troubled.has(thing.key) || thing.stuck !== null || thing.state !== "on",
      );
      if (hit) explained.add(hit.key);
      explained.add("you");
      count(fact, name, hit !== undefined);
    } else if (what === "away") {
      const who = day.people.find((one) => one.name.toLowerCase().includes(name))?.key ?? name;
      const blocks = day.blocks.filter((one) => one.who === who);
      // "I have to cover the club until five" is as good as "I can't until five".
      const instead = who === "you" ? left.find((thing) => thing.doer === "you" && covers(thing)) : undefined;
      explained.add(who);
      count(
        fact,
        name === "you" ? "until" : name,
        instead !== undefined ||
          blocks.some((one) => span.length === 1 || covers({ start: one.from, end: one.until })),
      );
      take(instead);
    } else {
      // Being needed somewhere, or minding somebody, is a new thing on the day or hours that are gone.
      const hit = left.find((thing) => isAbout(thing, name) && covers(thing));
      const block = day.blocks.find(
        (one) =>
          one.who === "you" &&
          `${one.where} ${one.why}`.toLowerCase().includes(name) &&
          covers({ start: one.from, end: one.until }),
      );
      explained.add("you");
      for (const one of day.people) if (one.name.toLowerCase().includes(name)) explained.add(one.key);
      count(fact, name, hit !== undefined || block !== undefined);
      take(hit);
    }
  }
  const isFirm = (name: string) => {
    const thing = all.find((one) => isAbout(one, name));
    return thing && isFixed(day, thing, "time") && isFixed(day, thing, "today");
  };
  for (const name of typed.fixed ?? []) count(`fixed ${name}`, name, isFirm(name) === true);
  for (const name of typed.loose ?? []) count(`loose ${name}`, name, isFirm(name) === false);

  for (const thing of left) score.invented.push(`${clock(thing.start)} ${thing.title}`);
  for (const thing of all)
    if (thing.stuck !== null && !explained.has(thing.key)) score.invented.push(`stuck ${thing.title}`);
  for (const { key, who, from, until } of day.blocks)
    if (!explained.has(who) && !/busy|^wait-|^here/.test(key))
      score.invented.push(`${nameOf(who)} away ${clock(from)}-${clock(until)}`);
  for (const { name, role } of day.people)
    if (
      role !== "you" &&
      !name
        .toLowerCase()
        .replace(/^(?:the|your) /, "")
        .split(/\W+/)
        .some((word) => knows(text, word))
    )
      score.invented.push(`somebody called ${name}`);
  score.falselyWell = saysItWorks && (typed.breaks === true || score.wrong.length + score.asked.length > 0);
  return score;
}

/** "Mom" for "mum", "son" for "sons": the first letters are enough. */
const knows = (text: string, word: string) => word.length > 1 && text.includes(word.slice(0, 4));

/** Work that is cut around lunch is still one thing. */
function whole(things: readonly Thing[]): Thing[] {
  const all: Thing[] = [];
  for (const thing of things) {
    const i = all.findIndex(({ title, doer }) => title === thing.title && doer === thing.doer);
    // Twice on one day is not cut in two: a part takes up again soon after the other one ends.
    if (i >= 0 && thing.start - all[i]!.end <= 150 && isPart(things, all[i]!, thing))
      all[i] = { ...all[i]!, end: thing.end };
    else all.push(thing);
  }
  return all;
}
const isPart = (things: readonly Thing[], a: Thing, b: Thing) =>
  things.some((one) => one !== a && one !== b && one.start >= a.end && one.end <= b.start);

function fits(thing: Thing, when: string): boolean {
  if (when === "~") return true;
  const [start, end] = when.split("-");
  if (!start) return thing.end <= minutes(end!);
  return thing.start === minutes(start) && (!end || thing.end === minutes(end));
}
