import { literal } from "../literal.ts";
import type { Day } from "../types.ts";
import { kindOf } from "../kinds.ts";
import { inside, nameThing, upper } from "../words.ts";
import { account, isTheWay, whenIs } from "./account.ts";
import type { Account } from "./account.ts";
import { bareName, sharesAWord } from "./amiss.ts";
import type { Amiss } from "./amiss.ts";
import { isNamedIn, isOffer } from "./offer.ts";
import { minuteIn, QUESTIONS, written } from "./told.ts";
import type { Told, ToldNews, ToldThing, ToldWish } from "./told.ts";
import { Words } from "./words.ts";

/** A day read as well as it can be, and in `unsure` everything that was not, in sentences for whoever typed it. */
export type Settled = Account & { unsure: string[] };

const CHANGES =
  /\b(?:now|instead|cancell?ed|off|late|later|delayed|running|sick|ill|closed|shut|broken?|(?:moved|pushed|changed) (?:to|it))\b/i;
const SO_I_MUST =
  /^[\s,.]*(?:and )?so (?:now )?(?:i|we)(?:[\u2019\x27](?:ve|ll))? (?:also )?(?:must|have to|need to|got to|gotta|should|will|had to)\b/i;
/** "3 jobs tomorrow", and then all three. "Mom of 3." */
const HOW_MANY =
  /^\W*(?:(?:i(?:'|\u2019)?m|i am) )?(?:an? )?(?:(?:single |busy )?(?:mom|mum|mother|dad|father|parent) (?:of|to) \S+|(?:\p{L}+, )?(?:i (?:have|got|'ve got) )?(?:\d|two|three|four|five|six) (?:jobs|visits|clients|customers|appointments|meetings|things|calls|lessons|classes|kids|children)(?: (?:today|tomorrow|tmrw))?)\W*$/iu;
/** "I'm a freelance designer working from home", "I run a small cafe". */
const WHO_I_AM = /^\W*i(?:(?:'|\u2019)?m an?| am an?| run| own| work (?:as|for|from))\b[^\d]*$/i;
/** The first few words, without an hour, and a full stop behind them. */
const isOpening = (text: string, said: string) =>
  !/\d/.test(said) &&
  said.trim().split(/\s+/).length <= 5 &&
  new RegExp(`^\\W*${literal(said.trim().replace(/\W+$/, ""))}\\s*(?:[.:,!\n]|- )`, "i").test(text);
const HALF_DAY = 12 * 60,
  ABOUT_ME = /\b(?:i|i'm|i'd|i'll|me|we|us)\b/i;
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
  // They tell their day, and add something about a thing that is on it: where Mum lives, that it was at 10 before. Whoever is
  // told that nobody understood it looks for a mistake that is not there.
  const isOnDay = (said: string) => !isTrouble && told.things.some(({ title }) => sharesAWord(title, said));
  const isMore = (said: string) =>
    !CHANGES.test(said) &&
    (isOnDay(said) ||
      (!isTrouble && told.people.some(({ name, helps }) => helps === false && isNamedIn(said, name))));
  // The question about it says it better: "Do you take the swap with Dev?"
  const isAsked = (said: string) =>
    told.questions.some(
      ({ about }) => said.includes(about) || about.includes(said) || (!isTrouble && sharesAWord(about, said)),
    );
  /** "It is all a bit much": no hour, nothing that anybody does, and nothing that changed. */
  const isTalk = (said: string) =>
    (!isTrouble &&
      told.things.length > 2 &&
      (HOW_MANY.test(said) || (WHO_I_AM.test(said) && !CHANGES.test(said)))) ||
    // "Physio clinic." and then the patients: that is where they are all day.
    (!isTrouble && told.things.length > 2 && isOpening(text, said) && !CHANGES.test(said)) ||
    (!isTrouble &&
      told.things.length > 1 &&
      !/\d(?!\d*(?:st|nd|rd|th)\b)/.test(said) &&
      !CHANGES.test(said) &&
      !kindOf(said));
  /** "She lives next door but works until noon": from when she can help stands with her. */
  const isHerHours = (said: string) => {
    const hours = new Words(said).hours();
    return told.people.some(
      ({ name, from, until }) =>
        isNamedIn(said, name) && [from, until].some((at) => hours.has((minuteIn(at) ?? -1) % HALF_DAY)),
    );
  };
  const lost = (said: string) =>
    void (
      isMore(said) ||
      (!isTrouble && isHerHours(said)) ||
      isAsked(said) ||
      isTalk(said) ||
      (!isTrouble && isOffer(told, said)) ||
      unsure.add(notUnderstood(said))
    );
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
  const overlaps = (a: string, b: string) =>
    words.spansOf(a).some((x) => words.spansOf(b).some((y) => x.from < y.to && x.to > y.from));
  /**
   * "The oven is broken, so I must phone the repair man" is why there is a call to make, and not what stops it. "Mum wants me to
   * call her" is that call, and nobody has to go to her.
   */
  const isReasonFor = (one: ToldNews) => {
    if (one.what === "needed")
      return things.some(
        ({ said, with: along }) =>
          overlaps(said, one.said) &&
          (along ?? []).some((name) => [one.who, ...(one.with ?? [])].includes(name)),
      );
    if (one.what !== "off" || !one.things?.length) return false;
    const about = things.filter(({ key }) => one.things!.includes(key));
    return (
      about.length === one.things.length &&
      about.every(
        ({ said }) =>
          said.trim() === one.said.trim() ||
          words
            .spansOf(one.said)
            .some(({ to }) =>
              words
                .spansOf(said)
                .some(
                  ({ from, to: end }) => end > to && from <= to + 8 && SO_I_MUST.test(text.slice(to, end)),
                ),
            ),
      )
    );
  };
  const news = told.news.flatMap((one): ToldNews[] => {
    const is = of(one);
    if (!isTrouble && isReasonFor(one)) return [];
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
      // A friend with a broken ankle was in none of it: then nothing is missing, and nobody asks them for help either.
      isTrouble &&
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

  /** Nobody asks somebody who is not there, and to say so must not put them on the day. */
  const strangers = new Set<string>();
  const wishes = (told.wishes ?? []).flatMap((wish): ToldWish[] => {
    const is = of(wish),
      name = wish.what === "spare" && is.has("key") ? NAME.exec(wish.who ?? "")?.[0] : null;
    if (name) {
      strangers.add(bareName(name));
      unsure.add(`Nobody called ${name} is on this day, so no plan asks ${name}.`);
      return [];
    }
    // "Dad must not drive" is about Dad. The wish is about you, and would put you in taxis all day.
    if (wish.what === "noDriving" && !ABOUT_ME.test(wish.said)) {
      const other = [...told.people, ...day.people.filter(({ role }) => role !== "you")].find(({ name }) =>
        isNamedIn(wish.said, name),
      );
      if (other) {
        unsure.add(
          `I can't keep ${inside(other.name)} from driving. Look at who drives before you pick a plan.`,
        );
        return [];
      }
    }
    // Somebody made it up. What they did say is among the words that nobody used.
    if (is.has("quote")) return [];
    if (is.has("key") || is.has("half") || is.has("time")) return (lost(wish.said), []);
    return [is.has("night") ? { ...wish, from: later(wish.from), until: afterThat(wish) } : wish];
  });
  // "Pooja here." Whoever tells their day is nobody else on it.
  const self = SELF.exec(text)?.groups?.name?.toLowerCase();
  const people = told.people.filter(
    ({ name }) => !strangers.has(bareName(name)) && (isTrouble || bareName(name).toLowerCase() !== self),
  );
  const all = account(day, text, { ...told, people, things, news, wishes }, isTrouble);
  // Whatever went wrong and changes nothing is said all the same. Otherwise it looks as if nobody had heard it.
  const heard = news.find(({ what }) => what !== "nothing" && (isTrouble || what !== "slower"));
  if (heard && !all.shock && !all.questions.length && !isOnDay(heard.said))
    unsure.add(
      `I read "${heard.said.replace(/[.!?]+$/, "")}", but it changes nothing from now on. Check that the day is right.`,
    );
  // Nobody can ask it in a way that an answer would help.
  for (const { about } of told.questions)
    if (
      all.questions.length < QUESTIONS &&
      !all.questions.some((one) => one.about === about) &&
      !isMore(about)
    )
      unsure.add(notUnderstood(about));
  // A thing without a time, and no hour left to offer for it.
  for (const { title, start, by, end } of things) {
    if (minuteIn(start) ?? minuteIn(by) ?? minuteIn(end) ?? null) continue;
    if (isTheWay(title)) continue;
    // It has an hour by now: the pup is let out before it was alone for too long.
    if (all.things.some((one) => one.title.toLowerCase() === title.toLowerCase())) continue;
    if (
      !all.questions.some(({ kind, about }) => kind === "when" && about.toLowerCase() === title.toLowerCase())
    )
      unsure.add(whenIs({ title }));
  }
  // What the plans know of already is no riddle, also when more words stood around it.
  const isHeard = (says: string) => {
    const said = missedIn(says)?.toLowerCase();
    return (
      !!said &&
      (!!all.shock || all.busy.length > 0) &&
      news.some((one) => {
        const own = one.said.toLowerCase().replace(/[.!?]+$/, "");
        return one.what !== "nothing" && own.length > 9 && (said.includes(own) || own.includes(said));
      })
    );
  };
  return { ...all, unsure: [...unsure].filter((says) => !isHeard(says)) };
}

const SELF = /^\s*(?:hi|hey|hello)?[,!. ]*(?<name>\p{L}{2,}) here\s*[.,!:;-]/iu;
export const notUnderstood = (said: string) =>
  `I did not understand "${said.replace(/^["“”]+|[.!?"“”]+$/g, "")}".`;
/** The words that a sentence like that is about. */
export const missedIn = (says: string) => /^I did not understand "(.+)"\.$/s.exec(says)?.[1] ?? null;

const later = (time: string | null | undefined) => {
  const at = minuteIn(time);
  return at === null ? null : written(at + HALF_DAY);
};
const earlier = (time: string | null | undefined) => {
  const at = minuteIn(time);
  return at === null ? null : written(at - HALF_DAY);
};
const NAME = /^\p{Lu}[\p{L}'-]+$/u;
/** "Keep 1 to 2 free" is an afternoon all of it. */
const afterThat = ({ from, until }: ToldWish) =>
  until && minuteIn(until)! <= minuteIn(from)! + HALF_DAY ? later(until) : until;
const isSaid = (words: Words, title: string) =>
  title.split(/\s+/).some((word) => word.length > 3 && words.has(word));
