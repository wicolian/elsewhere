import { readFileSync } from "node:fs";
import { SAMPLES } from "../../src/index.ts";
import type { Day, Shock, Thing } from "../../src/index.ts";

/** Something a person would type or say, with the right answer. The answers were written down before there was a reader. */
export type Said = {
  text: string;
  /** What time it is when they say it. 8:00 when left out. */
  now?: string;
  /** The key of the sample day it is said about. */
  day?: string;
  /** The reader was improved while looking at this one. The others were only counted. */
  tune?: true;
  things: ThingSaid[];
  children?: string[];
  /** A word of everything that has no time and must not be guessed. */
  unsure?: string[];
  wrong?: WrongSaid | null;
};
/** `is` is part of the title. `to` is only there when they said it. `maybe`: leaving it out and saying so is right too. */
type ThingSaid = {
  is: string;
  at?: string;
  to?: string;
  place?: string | string[];
  who?: string;
  with?: string[];
  maybe?: true;
};
type WrongSaid = {
  blocks?: { who: string; until?: string }[];
  moves?: { thing: string; at?: string; to?: string; earlier?: number }[];
  /** Has to happen within the next hour and a half. */
  soon?: string[];
  stuck?: string[];
  add?: string[];
  slower?: true;
  or?: WrongSaid;
};

/** What any reader has to hand over, with or without a model behind it. */
export type Answer = { day: Day; shock: Shock | null; unsure: { from: number; to: number; says: string }[] };
export type Score = { verdict: "right" | "partly" | "wrong"; misses: string[] };

export const SAID: readonly Said[] = JSON.parse(
  readFileSync(new URL("./said.json", import.meta.url), "utf8"),
);
export const dayOf = (said: Said) => SAMPLES.find((s) => s.key === said.day)?.day;
export const nowOf = (said: Said) => dayOf(said)?.minute ?? minutes(said.now ?? "8:00");

const minutes = (time: string) => Number(time.split(":")[0]) * 60 + Number(time.split(":")[1]);
const plain = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, "");
const has = (text: string, part: string) => plain(text).includes(plain(part));

/** Right: nothing missing, nothing wrong, nothing made up. Partly: at least half of it. */
export function score(said: Said, answer: Answer): Score {
  const known = new Set(dayOf(said)?.things.map((t) => t.key));
  const left = answer.day.things.filter((t) => !known.has(t.key));
  const misses: string[] = [];
  let found = 0,
    asked = said.things.length;
  const isUnsure = (word: string) => answer.unsure.some((u) => has(said.text.slice(u.from, u.to), word));
  const name = (key: string | null) => answer.day.people.find((p) => p.key === key)?.name ?? "nobody";

  for (const want of said.things) {
    const same = left.filter((t) => has(t.title, want.is));
    const got = same.find((t) => want.at === undefined || t.start === minutes(want.at)) ?? same[0];
    if (got) left.splice(left.indexOf(got), 1);
    if (!got) {
      if (want.maybe && isUnsure(want.is)) found++;
      else misses.push(`no ${want.is}`);
      continue;
    }
    const wrong: string[] = [];
    if (want.at !== undefined && got.start !== minutes(want.at)) wrong.push(`starts at ${got.start / 60}`);
    if (want.to !== undefined && got.end !== minutes(want.to)) wrong.push(`ends at ${got.end / 60}`);
    if (!wrong.length) found++;
    if (want.place !== undefined && ![want.place].flat().includes(got.place))
      wrong.push(`is at ${got.place}`);
    if (name(got.doer) !== (want.who ?? "You")) wrong.push(`is done by ${name(got.doer)}`);
    for (const who of want.with ?? [])
      if (!got.with.some((key) => has(name(key), who))) wrong.push(`is without ${who}`);
    for (const w of wrong) misses.push(`${want.is} ${w}`);
  }
  for (const thing of left) misses.push(`made up ${thing.title}`);

  for (const child of said.children ?? [])
    if (!answer.day.people.some((p) => has(p.name, child) && p.role === "child"))
      misses.push(`${child} is not a child`);
  for (const p of answer.day.people)
    if (
      p.role !== "desk" &&
      p.role !== "you" &&
      !has(said.text, p.name.replace(/^The /, "")) &&
      !dayOf(said)?.people.includes(p)
    )
      misses.push(`made up ${p.name}`);
  for (const word of said.unsure ?? []) if (!isUnsure(word)) misses.push(`does not say it left out ${word}`);

  if (said.wrong) {
    const tries = [said.wrong, ...(said.wrong.or ? [said.wrong.or] : [])].map((want) =>
      wrongMisses(want, answer, said),
    );
    const best = tries.sort((a, b) => a.misses.length - b.misses.length)[0]!;
    misses.push(...best.misses);
    [found, asked] = [found + best.found, asked + best.asked];
  } else if (answer.shock) misses.push("made up something that went wrong");

  const verdict = !misses.length ? "right" : asked > 0 && found >= asked / 2 ? "partly" : "wrong";
  return { verdict, misses };
}

function wrongMisses(
  want: WrongSaid,
  { day, shock }: Answer,
  said: Said,
): { misses: string[]; found: number; asked: number } {
  const misses: string[] = [];
  let found = 0,
    asked = 0;
  const check = (fine: boolean, miss: string) => {
    asked++;
    if (fine) found++;
    else misses.push(miss);
  };
  if (!shock) return { misses: ["does not see what went wrong"], found: 0, asked: 1 };

  const isThing = (key: string, word: string) =>
    key === word || has(day.things.find((t) => t.key === key)?.title ?? "", word);
  const old = (key: string): Thing | undefined => day.things.find((t) => t.key === key);
  const now = nowOf(said);
  for (const b of want.blocks ?? []) {
    const who = day.people.find((p) => p.name === b.who)?.key;
    check(
      shock.blocks.some((x) => x.who === who && (b.until === undefined || x.until === minutes(b.until))),
      `${b.who} is not blocked right`,
    );
  }
  for (const m of want.moves ?? [])
    check(
      shock.move.some(
        (x) =>
          isThing(x.thing, m.thing) &&
          (m.at === undefined || x.start === minutes(m.at)) &&
          (m.to === undefined || x.end === minutes(m.to)) &&
          (m.earlier === undefined || x.start === old(x.thing)!.start - m.earlier),
      ),
      `${m.thing} does not move right`,
    );
  for (const s of want.soon ?? [])
    check(
      shock.move.some((x) => isThing(x.thing, s) && x.start >= now && x.start <= now + 90),
      `${s} is not soon`,
    );
  for (const s of want.stuck ?? [])
    check(
      shock.stuck.some((x) => isThing(x.thing, s)),
      `${s} is not stuck`,
    );
  for (const a of want.add ?? [])
    check(
      shock.add.some((t) => has(t.title, a)),
      `nobody has to look after ${a}`,
    );
  if (want.slower) check((shock.travel ?? 0) > day.travel, "getting around is not slower");

  if (!want.blocks && shock.blocks.length) misses.push("blocks somebody for no reason");
  if (!want.moves && !want.soon && shock.move.length) misses.push("moves something for no reason");
  if (!want.stuck && shock.stuck.length) misses.push("stops something for no reason");
  if (!want.slower && shock.travel !== null) misses.push("makes travel slower for no reason");
  return { misses, found, asked };
}
