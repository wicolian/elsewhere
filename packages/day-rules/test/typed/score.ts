import { applyShock, nameOf, problems, read } from "../../src/index.ts";
import type { Day, Reading, Shock, Thing } from "../../src/index.ts";
import type { Typed } from "./days.ts";

/** right: as written down. asked: something is missing, and the reader says so. wrong: made up, misread, or left out without a word. */
export type Verdict = "right" | "asked" | "wrong";
export type Score = { verdict: Verdict; misses: string[]; reading: Reading };

const EIGHT = "8:00";
const minutes = (time: string) => Number(time.split(":")[0]) * 60 + Number(time.split(":")[1]);
const time = (minute: number) => `${Math.floor(minute / 60)}:${String(minute % 60).padStart(2, "0")}`;
const span = ({ start, end }: { start: number; end: number }) => `${time(start)}-${time(end)}`;
const words = (text: string) => text.toLowerCase().split(/\s+/).filter(Boolean);
const hasAll = (text: string, all: string[]) => all.every((word) => text.toLowerCase().includes(word));

export function hear({ text, now, before }: Typed): Reading {
  const minute = minutes(now ?? EIGHT);
  return read(text, before === undefined ? { minute } : { minute, day: broken(read(before, { minute })) });
}

/** The day they had planned, with what went wrong in it. */
export const broken = ({ day, shock }: Reading): Day => (shock ? applyShock(day, shock) : day);

/** What a trouble does, one line each: "you home until 24:00", "dentist to 14:45-15:25", "violin off", "rides slower". */
export function troubleOf(day: Day, shock: Shock | null): string[] {
  if (!shock) return [];
  const all = [...day.things, ...shock.add];
  const title = (key: string) => all.find((t) => t.key === key)?.title ?? key;
  const cared = new Set(shock.add.flatMap((t) => t.with));
  return [
    ...shock.blocks
      .filter((b) => !cared.has(b.who))
      .map((b) => `${nameOf(day, b.who)} ${b.where ?? "away"} until ${time(b.until)}`),
    ...shock.move.map((m) => `${title(m.thing)} to ${span(m)}`),
    ...shock.stuck.map((s) => `${title(s.thing)} off`),
    ...shock.add.map((t) => `new ${t.title} ${span(t)}`),
    ...(shock.travel === null ? [] : [`rides slower ${shock.travel}`]),
  ];
}

export function score(typed: Typed): Score {
  const reading = hear(typed),
    { day, shock, unsure } = reading;
  const misses: string[] = [],
    open: string[] = [];
  const asked = unsure.filter((u) => u.kind === "left out").map((u) => typed.text.slice(u.from, u.to));
  const isAsked = (all: string[]) =>
    asked.some((said) => all.some((word) => word.length > 2 && said.toLowerCase().includes(word)));

  // What the day was before is not what this text says.
  const old =
    typed.before === undefined ? null : broken(read(typed.before, { minute: minutes(typed.now ?? EIGHT) }));
  const left = whole(
    old
      ? {
          ...reading,
          day: { ...day, things: day.things.filter((t) => !old.things.some((o) => o.key === t.key)) },
        }
      : reading,
  );
  // The ones with a time first, so "15:00 call" does not take the call at eleven.
  for (const want of typed.stops) {
    const { maybe, when, named } = parse(want);
    const same = left.filter(
      (t) =>
        hasAll(t.title, named) ||
        hasAll(`${t.title} ${t.with.map((key) => nameOf(day, key)).join(" ")} ${t.where}`, named),
    );
    const got = same.find((t) => fits(t, when)) ?? (same.length === 1 ? same[0] : undefined);
    if (got) {
      left.splice(left.indexOf(got), 1);
      if (!fits(got, when)) misses.push(`${want}: is at ${span(got)}`);
    } else if (!maybe) (isAsked(named) ? open : misses).push(`no ${want}`);
    else if (!isAsked(named)) misses.push(`says nothing about ${want}`);
  }
  for (const thing of left) misses.push(`made up ${time(thing.start)} ${thing.title}`);
  for (const word of typed.asks ?? [])
    if (!isAsked([word.toLowerCase()])) misses.push(`does not ask about ${word}`);

  const trouble = troubleOf(day, shock);
  const extra = new Set(trouble);
  for (const want of typed.wrong ?? []) {
    const maybe = want.startsWith("?");
    const got = want
      .replace("?", "")
      .split(" | ")
      .flatMap((one) => trouble.filter((line) => hasAll(line, words(one))));
    for (const line of got) extra.delete(line);
    if (!got.length && !maybe) misses.push(`does not see: ${want}`);
  }
  for (const line of extra) misses.push(`made up trouble: ${line}`);
  const helps = helpersOf(reading);
  for (const want of typed.helps ?? [])
    if (!helps.includes(want)) misses.push(`does not know who helps: ${want}`);
  for (const help of helps) if (!typed.helps?.includes(help)) misses.push(`made up help: ${help}`);
  if (!typed.clashes && !typed.before)
    for (const { says } of problems(day)) misses.push(`breaks before anything went wrong: ${says}`);

  return {
    verdict: misses.length ? "wrong" : open.length ? "asked" : "right",
    misses: [...misses, ...open],
    reading,
  };
}

/** Everybody without a part in the day, and the hours they have for you. */
function helpersOf({ day, shock }: Reading): string[] {
  const all = [...day.things, ...(shock?.add ?? [])],
    busy = (who: string) => day.blocks.filter((b) => b.who === who && /-busy(?:-\d+)?$/.test(b.key));
  return day.people
    .filter(
      (p) =>
        p.role === "adult" &&
        !shock?.blocks.some((b) => b.who === p.key) &&
        (busy(p.key).length || !all.some((t) => t.doer === p.key || t.with.includes(p.key))),
    )
    .map((p) => {
      const free = freeIn(busy(p.key), day.minute);
      return `${p.name}${!busy(p.key).length ? "" : !free ? " never" : ` ${span(free)}`}`;
    });
}
function freeIn(busy: { from: number; until: number }[], now: number): { start: number; end: number } | null {
  let start = now,
    end = 24 * 60;
  for (const { from, until } of busy)
    if (from <= start) start = until;
    else if (until === 24 * 60) end = from;
  return start < end ? { start, end } : null;
}

/** Work that is cut around lunch is still one thing. The parts after the first one have no words of their own. */
function whole({ day, pieces }: Reading): Thing[] {
  const all: Thing[] = [];
  for (const thing of day.things) {
    const first = pieces.some((p) => p.thing === thing.key)
      ? undefined
      : all.find((t) => t.title === thing.title);
    if (first) all[all.indexOf(first)] = { ...first, end: thing.end };
    else all.push(thing);
  }
  return all;
}

function parse(want: string): { maybe: boolean; when: string; named: string[] } {
  const [when = "", ...named] = want.replace("?", "").split(" ");
  return { maybe: want.startsWith("?"), when, named: words(named.join(" ")) };
}
function fits(thing: Thing, when: string): boolean {
  if (when === "~") return true;
  if (when.startsWith("<")) return thing.end <= minutes(when.slice(1));
  const [start, end] = when.split("-");
  return (!start || thing.start === minutes(start)) && (!end || thing.end === minutes(end));
}
