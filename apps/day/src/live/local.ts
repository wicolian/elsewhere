import {
  SAMPLES,
  TEMPERS,
  answersFirst,
  applyShock,
  changes,
  arriveLate,
  choiceIn,
  letters,
  loose,
  measure,
  plan as makePlan,
  problems,
  promise,
  pull,
  toTell,
  unkept,
  unsolved,
  withoutWish,
  type Day,
  type TemperKey,
  type Sample,
  trusting,
} from "day-rules";
import { shownTo } from "../../convex/shows";
import { useEffect, useMemo, useRef, useState } from "react";
import { shapesOf } from "../../convex/same";
import { titlesOf } from "../../convex/same";
import { HELD } from "./held";
import type { DayApp, Letter, Plan, Yours } from "./types";
import { understand } from "./understand";

type Copy = { day: Day; doing: string | null; words: Record<string, string> };
type Room = {
  real: Day;
  letters: Letter[];
  yours: Yours[];
  copies: Record<string, Copy> | null;
};

type Arrival = { sample?: Sample; broke?: string | null; solved?: boolean };

/** How long somebody waits for you to answer in their place. */
const PATIENCE = 45_000;
/** And this long when you are choosing what to say for them. */
const CHOOSING = 3 * 60_000;
/** How long one lever takes to pull in the browser version, so you can follow what happens. */
const BEAT = 420;

/**
 * The whole app without a server: rules only, one visitor, nothing kept. The landing page runs on it, and so do the
 * pictures we look at while building.
 */
export function useLocalDay({ sample = SAMPLES[0]!, broke = null, solved = false }: Arrival = {}): DayApp {
  const fresh = (): Room => ({ real: sample.day, letters: [], yours: [], copies: null });
  const [room, setRoom] = useState(() => arrive(fresh(), sample, broke, solved));
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const later = (ms: number, act: () => void) => void timers.current.add(setTimeout(act, ms));
  const quiet = () => {
    timers.current.forEach(clearTimeout);
    timers.current.clear();
  };
  useEffect(() => quiet, []);

  const plans = useMemo(() => room.copies && rank(room.real, room.copies), [room]);

  const change = (key: string, next: (copy: Copy) => Copy) =>
    setRoom((now) =>
      now.copies?.[key] ? { ...now, copies: { ...now.copies, [key]: next(now.copies[key]) } } : now,
    );

  const tell = async (text: string) => {
    setRoom((now) => ({ ...now, real: understand(text, now.real).day, letters: [], copies: null }));
    return true;
  };
  return {
    state: {
      id: sample.key,
      day: room.real,
      mine: true,
      sample: { key: sample.key, name: sample.name, says: sample.says, shocks: sample.shocks },
      letters: room.letters,
      reading: false,
      unsure: [],
      questions: [],
      choice: choiceIn(room.real),
      shared: false,
      midnight: null,
      from: null,
      yours: room.yours,
    },
    owning: null,
    plans,
    usePlanDay: (key) => room.copies?.[key]?.day,
    useClashes: () => [],
    shock(key) {
      const shock = sample.shocks.find((one) => one.key === key);
      if (shock) setRoom((now) => ({ ...now, real: applyShock(now.real, shock), letters: [], copies: null }));
    },
    tell,
    add: tell,
    // Only the server asks. In the browser the rules read what they can, and there is nobody to answer to.
    answer: () => {},
    takeBack: (wish) => setRoom((now) => ({ ...now, real: withoutWish(now.real, wish), copies: null })),
    giveUp: (thing) =>
      setRoom((now) => ({
        ...now,
        real: {
          ...now.real,
          things: now.real.things.map((one) => (one.key === thing ? { ...loose(one), state: "off" } : one)),
        },
        copies: null,
      })),
    goLate: (thing) =>
      setRoom((now) => ({ ...now, real: arriveLate(now.real, thing) ?? now.real, copies: null })),
    letHelp: (_, who) => setRoom((now) => ({ ...now, real: trusting(now.real, who), copies: null })),
    solve() {
      quiet();
      const start = room.real;
      setRoom((now) => ({
        ...now,
        copies: Object.fromEntries(
          TEMPERS.map((temper) => [temper.key, { day: now.real, doing: "Reading your day", words: {} }]),
        ),
      }));
      TEMPERS.forEach((temper, i) => {
        const { pulls } = makePlan(start, temper.key);
        let day = start;
        pulls.forEach(({ name, args }, step) => {
          const next = pull(day, name, args);
          day = next.day;
          const after = day;
          later(900 + i * 130 + step * BEAT, () =>
            change(temper.key, (copy) => ({ ...copy, day: after, doing: next.says })),
          );
        });
        later(1100 + i * 130 + pulls.length * BEAT, () =>
          change(temper.key, (copy) => ({ ...copy, doing: null })),
        );
      });
    },
    async keep(key) {
      const copy = room.copies?.[key];
      if (!copy) return false;
      const held = lettersOf(room.real, copy);
      // One of them waits for you to answer in their place, as on the server. The others answer by themselves.
      const yours = answersFirst(copy.day, held);
      setRoom({
        real: copy.day,
        copies: null,
        letters: held.map((letter) => ({
          ...{ ...letter, state: "sent" },
          waits: letter === yours ? Date.now() + PATIENCE : null,
        })),
        yours: toTell(room.real, copy.day).map((one) => ({ ...one, done: false })),
      });
      held.forEach((letter, i) => {
        if (!letter.asks) return;
        later(letter === yours ? PATIENCE : 2600 + i * 1400, () =>
          setRoom((now) => byItself(now, letter.to)),
        );
      });
      return true;
    },
    answerFor: async ({ to }, answer, note, cant) => setRoom((now) => answered(now, to, answer, note, cant)),
    holdOn({ to }) {
      const waits = Date.now() + CHOOSING;
      setRoom((now) => ({
        ...now,
        letters: now.letters.map((one) => (one.to === to && one.waits ? { ...one, waits } : one)),
      }));
      later(CHOOSING, () => setRoom((now) => byItself(now, to)));
    },
    async pull(key, name, args) {
      try {
        const day = key ? room.copies?.[key]?.day : room.real;
        const next = pull(day!, name, args).day;
        if (key) change(key, (copy) => ({ ...copy, day: next }));
        else setRoom((now) => ({ ...now, real: next }));
        return null;
      } catch (error) {
        return error instanceof Error ? error.message : "That does not work.";
      }
    },
    async write(key, to, text) {
      change(key, (copy) => ({ ...copy, words: { ...copy.words, [to]: text } }));
      return null;
    },
    told: (one, done) =>
      setRoom((now) => ({
        ...now,
        yours: now.yours.map((other) => (other === one ? { ...other, done } : other)),
      })),
    hears: false,
    talk: null,
    restart() {
      quiet();
      setRoom(fresh());
    },
  };
}

/** Coming in by a link, the day can already be broken, and the eight already done. */
function arrive(room: Room, sample: Sample, broke: string | null, solved: boolean): Room {
  const shock = sample.shocks.find((one) => one.key === broke);
  if (!shock) return room;
  const real = applyShock(room.real, shock);
  if (!solved) return { ...room, real };
  const finished = (key: TemperKey): Copy => {
    let day = real;
    for (const { name, args } of makePlan(real, key).pulls) day = pull(day, name, args).day;
    return { day, doing: null, words: {} };
  };
  return { ...room, real, copies: Object.fromEntries(TEMPERS.map(({ key }) => [key, finished(key)])) };
}

function lettersOf(real: Day, copy: Copy): Letter[] {
  const shows = shownTo(real, copy.day);
  return letters(real, copy.day).map(({ to, asks, about, text }) => ({
    ...HELD,
    ...{ to, asks, about, shows: shows.get(to) ?? [], text: copy.words[to] ?? text },
  }));
}

/** Nobody has answered for them, and nobody is still thinking about it. A timer may be a moment early. */
const byItself = (now: Room, to: string): Room =>
  now.letters.some((one) => one.to === to && (one.waits ?? 0) > Date.now() + 500)
    ? now
    : answered(now, to, "yes", "Of course. On it.");

/** An answer is a new fact: after a no they are not free for what they were asked for, and the day is broken again. */
function answered(now: Room, to: string, answer: "yes" | "no", note?: string, cant?: string[]): Room {
  const letter = now.letters.find((one) => one.to === to && one.state === "sent");
  if (!letter) return now;
  const all = now.letters.map((one) =>
    one === letter
      ? {
          ...{ ...one, state: answer, note: note ?? null, waits: null },
          ...{ partly: answer === "no" && !!cant, refused: titlesOf(now.real.things, cant) },
        }
      : one,
  );
  if (answer === "yes") return { ...now, letters: all };
  const why = `${now.real.people.find(({ key }) => key === to)?.name ?? "They"} said no.`;
  const lost = now.real.things.filter(
    ({ key, state, doer, with: others }) =>
      (cant ?? letter.about).includes(key) && state === "on" && (doer === to || others.includes(to)),
  );
  const blocks = lost.map(({ key, start, end }) => ({
    ...{ key: `no-${to}-${key}-${now.real.blocks.length}` },
    ...{ who: to, from: start, until: end, where: null, why, about: key },
  }));
  return {
    ...{ ...now, letters: all, copies: null },
    real: { ...now.real, wrong: why, blocks: [...now.real.blocks, ...blocks] },
  };
}

function rank(real: Day, copies: Record<string, Copy>): Plan[] {
  const all = TEMPERS.map((temper) => {
    const copy = copies[temper.key]!;
    const m = measure(real, copy.day);
    const left = problems(copy.day, real).map(({ says }) => says);
    const untrue = promise(temper.key, real, copy.day);
    const missed = unkept(real, copy.day);
    const score =
      general(m) + (untrue ? 0 : KEEPS_ITS_WORD) - left.length * STILL_BROKEN - missed.length * NOT_AS_ASKED;
    return { temper, copy, left, missed, untrue, score };
  });
  const done = all.every(({ copy }) => copy.doing === null);
  const order = [...all].sort((a, b) => b.score - a.score);
  const shapes = shapesOf(
    real,
    order.map(({ copy, left }) => ({ day: copy.day, works: !left.length })),
  );
  return all.map((one) => ({
    ...{ key: one.temper.key, name: one.temper.name, says: one.temper.says, doing: one.copy.doing },
    ...{
      rank: done ? order.indexOf(one) + 1 : null,
      by: "rules",
      earlier: null,
      mind: null,
      world: null,
      failed: false,
      problems: one.left,
      unkept: one.missed,
      unsolved: unsolved(one.copy.day, real),
      untrue: one.copy.doing === null ? one.untrue : null,
    },
    ...{ changes: changes(real, one.copy.day), letters: lettersOf(real, one.copy) },
    shape: one.copy.doing === null ? shapes[order.indexOf(one)]! : null,
  }));
}

/** A plan that does what its name says comes before one that does not quite. */
const KEEPS_ITS_WORD = 3;
/** And a day that works comes before all that do not. */
const STILL_BROKEN = 100,
  NOT_AS_ASKED = 30;
/** Which plan most people would look at first: keeps the most, asks the least. */
const general = (m: ReturnType<typeof measure>) =>
  m.kept * 3 +
  (m.keptBig ? 6 : 0) -
  m.moved -
  m.dropped * 2 -
  m.asks.length * 1.5 +
  Math.min(m.slack, 30) / 10;
