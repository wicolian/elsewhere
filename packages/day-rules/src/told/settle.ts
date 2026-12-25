import type { Day } from "../types.ts";
import { inside, nameThing, upper } from "../words.ts";
import { account, isTheWay } from "./account.ts";
import type { Account } from "./account.ts";
import type { Amiss } from "./amiss.ts";
import { minuteIn, written } from "./told.ts";
import type { Told, ToldNews, ToldThing } from "./told.ts";
import { Words } from "./words.ts";

/** A day read as well as it can be, and in `unsure` everything that was not, in sentences for whoever typed it. */
export type Settled = Account & { unsure: string[] };

const HALF_DAY = 12 * 60;

/**
 * The reader has had its second go. What the words still do not bear out is taken out again, and what they say and nobody
 * understood is said out loud. Nothing goes missing in silence.
 */
export function settle(
  day: Day,
  text: string,
  told: Told,
  wrong: readonly Amiss[],
  isTrouble = false,
): Settled {
  const words = new Words(text),
    unsure = new Set<string>();
  const lost = (said: string) => void unsure.add(notUnderstood(said));
  const of = (about: Amiss["about"]) =>
    new Set(wrong.filter((one) => one.about === about).map((w) => w.wrong));

  const things = told.things.flatMap((thing): ToldThing[] => {
    const is = of(thing);
    if (is.has("key") || day.things.some(({ key }) => key === thing.key)) return [];
    // What comes up while things go wrong is nearly always yours to do.
    if (is.has("who")) thing = { ...thing, who: null, with: [...(thing.with ?? []), thing.who!] };
    // Not letter by letter, but these are their words. Otherwise somebody made it up.
    if (is.has("quote") && !isSaid(words, thing.title)) return [];
    if (is.has("time")) return [{ ...thing, start: null, end: null, by: null }];
    if (is.has("late"))
      return [{ ...thing, start: earlier(thing.start), end: earlier(thing.end), by: earlier(thing.by) }];
    return [is.has("night") ? { ...thing, start: later(thing.start), end: later(thing.end) } : thing];
  });
  const keys = new Set([...day.things, ...things].map(({ key }) => key));
  const news = told.news.flatMap((one): ToldNews[] => {
    const is = of(one);
    if (is.has("who") && (!one.who || one.who === "you")) {
      const someone = told.people.find(({ name }) => one.said.toLowerCase().includes(name.toLowerCase()));
      if (someone) return [{ ...one, who: someone.name }];
    }
    // The new thing is on the day with that time. There is nothing to move.
    if (is.has("fresh")) return [];
    if (is.has("other")) {
      lost(one.said);
      return [];
    }
    if (is.has("about")) {
      const about = [...day.things, ...things].find(({ key }) => key === one.things?.[0]);
      if (about)
        unsure.add(
          `I took "${one.said.replace(/[.!?]+$/, "")}" to be about ${nameThing(about)}. Check that this is right.`,
        );
    }
    if (is.has("same")) {
      if (
        !things.some(({ said }) =>
          words
            .spansOf(said)
            .some((a) => words.spansOf(one.said).some((b) => a.from < b.to && a.to > b.from)),
        )
      )
        lost(one.said);
      return [];
    }
    const about = one.things?.filter((key) => keys.has(key)) ?? null;
    if (is.has("half") || (is.has("key") && !about?.length) || (is.has("time") && one.what === "newTime")) {
      lost(is.has("quote") ? one.why : one.said);
      return [];
    }
    return [{ ...one, things: about, ...(is.has("time") ? { from: null, until: null } : {}) }];
  });
  for (const { wrong: what, about } of wrong) {
    if ((what === "unused" || what === "hour") && typeof about === "string") lost(about);
    if (
      what === "who" &&
      typeof about === "object" &&
      "what" in about &&
      about.who &&
      !/^(?:you|me|i)$/i.test(about.who)
    )
      unsure.add(
        `I don't know what ${inside(upper(about.who.replace(/^my /i, "your ")))} was going to do in your day.`,
      );
    if (what === "still")
      unsure.add("I could not make out what this changes. Say who can't do what, or what has a new time.");
  }

  const all = account(day, text, { ...told, things, news }, isTrouble);
  // Whatever went wrong and changes nothing is said all the same. Otherwise it looks as if nobody had heard it.
  const heard = news.find(({ what }) => what !== "nothing");
  if (heard && !all.shock && !all.questions.length)
    unsure.add(
      `I read "${heard.said.replace(/[.!?]+$/, "")}", but it changes nothing from now on. Check that the day is right.`,
    );
  // A thing without a time, and no hour left to offer for it.
  for (const { title, start, by, end } of things) {
    if (minuteIn(start) ?? minuteIn(by) ?? minuteIn(end) ?? null) continue;
    if (isTheWay(title)) continue;
    if (
      !all.questions.some(({ kind, about }) => kind === "when" && about.toLowerCase() === title.toLowerCase())
    )
      unsure.add(`When is ${nameThing({ title })}?`);
  }
  return { ...all, unsure: [...unsure] };
}

export const notUnderstood = (said: string) => `I did not understand "${said.replace(/[.!?]+$/, "")}".`;

const later = (time: string | null | undefined) => {
  const at = minuteIn(time);
  return at === null ? null : written(at + HALF_DAY);
};
const earlier = (time: string | null | undefined) => {
  const at = minuteIn(time);
  return at === null ? null : written(at - HALF_DAY);
};
const isSaid = (words: Words, title: string) =>
  title.split(/\s+/).some((word) => word.length > 3 && words.has(word));
