import { literal } from "../literal.ts";
import { bareName } from "./amiss.ts";
import { minuteIn, written } from "./told.ts";
import type { Told, ToldNews, ToldThing } from "./told.ts";

// The slips of a reader in a hurry, one rule for each. Every one of them came up in a day that somebody typed, and made a plan
// that nobody would follow.

const HOUR = 60;
const YOU = /^(?:you|me|i|myself)$/i;
/** Whoever works with you, or for you, and lets you down. The work goes on without them. */
const CREW =
    /\b(?:(?:sous.?|head |line |pastry )?chef|kitchen porter|waiter|waitress|barista|bar ?(?:man|maid|tender|staff)|cashier|receptionist|(?:teaching |shop |lab |stage )?assistant|apprentice|trainee|intern|temp|deputy|helper|stand-?in|(?:sub|substitute|supply|cover) ?teacher|page turner|face painter|second (?:shooter|photographer|guide)|(?:third|other|second) guide|colleague|co-?worker|sales(?:man|woman|person)|staff)\b/i,
  LET_DOWN =
    /\b(?:ill|sick|poisoning|flu|covid|fever|broken|cancell?ed|bailed|quit|resigned|off (?:today|sick)|called in|(?:can(?:no|['’])?t|not) (?:come|make it|coming|in)|no.?show|pulled out|late|stuck|overslept)\b/i;
/** They come to where you are, and you go on with what you do. */
const COMES_BY =
  /\b(?:delivery|deliveries|inspector|inspection|critic|supplier|courier|rep|(?:repair|fridge|boiler|oven|delivery|gas|coffee) ?(?:guy|man|person|woman)|(?:fridge|oven|boiler|till|freezer|dishwasher|coffee machine) (?:repair|service|check))\b/i;
const A_TRADE =
  /\b(?:fitter|plumber|electrician|engineer|builder|joiner|roofer|decorator|cleaner|gardener|courier|installer|surveyor|inspector|driver|man|guy|delivery ?(?:man|woman|person))$/i;
/** "Dario said he could maybe do something after twelve" is when he is free, and nothing that happens. */
const AN_OFFER = /\b(?:could|can|might|maybe|offered|happy to|willing to)\b/i,
  SOMETHING = /^(?:something|anything|help|some help|hand)\b/i;
const LOCKED_OUT =
  /\b(?:locked (?:him|her|them)sel(?:f|ves) out|(?:is|are|got) locked out|(?:lost|forgot|forgotten) (?:his|her|their) keys?)\b/i;
const LIFTING = /\b(?:can(?:no|['’])?t|cannot|not allowed to|shouldn['’]?t) (?:lift|carry|bend)\b/i,
  HEAVY =
    /\b(?:deliver\w*|milk\w*|muck\w*|load\w*|unload\w*|carry\w*|mov(?:e|ing|ers)|lift\w*|garden\w*|dig\w*|feed the|gym|football|rugby|run|running|swim\w*|yoga|dance|training|restock\w*|shift the)\b/i;
const CANT_GET_OUT =
  /\b(?:can(?:no|['’])?t|cannot|unable to|no way to) (?:get|go|leave|come)\b(?: \S+){0,3}? (?:out|down|outside|building|house|flat|home|stairs)\b|\b(?:housebound|snowed in|locked in)\b/i;
const SCHOOL_CALLS = /\b(?:school|nursery|creche|daycare|preschool)\b/i,
  IS_ILL = /\b(?:temperature|fever|sick|ill|throwing up|vomit\w*|hurt|unwell|chickenpox|nits)\b/i;
const REPAIR =
  /\b(?:repairs?|fix(?:es|ing)?|engineer|mechanic|(?:repair|service) ?(?:man|guy|woman|person)|guy|man)\b/i;
const ALONE = /\balone\b[^.;!?]*?\b(?:more|longer) than (?<hours>\d+|two|three|four|five|six) hours?\b/i;
const NUMBERS = ["", "one", "two", "three", "four", "five", "six"];
/** A day has no such thing in it. It is a slip of the pen. */
const TOO_LONG = 16 * HOUR;

/** "The pup can't be alone more than 4 hours", and you are at work from eight: somebody is there by noon. */
export function aloneUntil(
  said: string,
  things: readonly ToldThing[],
): { at: number; while: ToldThing } | null {
  const hours = ALONE.exec(said)?.groups?.hours?.toLowerCase();
  if (!hours) return null;
  const most = (NUMBERS.indexOf(hours) > 0 ? NUMBERS.indexOf(hours) : Number(hours)) * HOUR;
  const long = things
    .filter(({ who, place }) => (!who || YOU.test(who)) && place !== "home")
    .toSorted((a, b) => lasts(b) - lasts(a))[0];
  return long && lasts(long) > most ? { at: minuteIn(long.start)! + most, while: long } : null;
}

const quiet = (said: string, one?: Partial<ToldThing>): ToldNews => ({
  what: "nothing",
  said,
  why: said,
  from: one?.start ?? null,
  until: one?.end ?? one?.by ?? null,
});
export const isNamedIn = (title: string, name: string) =>
  new RegExp(`(?<![\\p{L}])${literal(bareName(name))}(?![\\p{L}])`, "iu").test(title);

/** What was meant, where a reader in a hurry wrote down something else. */
export function hurried(told: Told): Told {
  const extra: ToldThing[] = [],
    gone = new Map<ToldThing, ToldNews | null>();
  const isLettingDown = ({ said }: ToldNews) => CREW.test(said) && LET_DOWN.test(said);
  const away = new Set(
    told.news
      .filter(isLettingDown)
      .flatMap(({ who, with: others }) => [who, ...(others ?? [])])
      .filter((name): name is string => !!name && !YOU.test(name)),
  );
  const isAway = (name: string) => [...away].some((one) => bareName(one) === bareName(name));
  const work = told.things.filter(({ place }) => place === "work"),
    shops = [...new Set(work.flatMap(({ where }) => (where ? [where] : [])))];

  let things = told.things.map((one): ToldThing => {
    const start = minuteIn(one.start),
      end = minuteIn(one.end);
    const isASlip = start !== null && end !== null && (end - start > TOO_LONG || (end === start && !!one.by));
    // Without the sous chef it is still lunch service. A one to one with her is not.
    const guests = one.with?.filter((name) => !isAway(name) || isNamedIn(one.title, name)) ?? null;
    return {
      ...one,
      ...(isASlip ? { start: one.by ? null : (one.start ?? null), end: null } : {}),
      ...(guests ? { with: guests } : {}),
      // Whoever fits the rail does not fetch your father. You are the one who is there.
      ...(one.who && A_TRADE.test(one.who.trim()) ? { who: null } : {}),
      // The flour comes to the shop where you ice the cake.
      ...(one.place === "work" && !one.where && shops.length === 1 ? { where: shops[0]! } : {}),
    };
  });

  for (const one of things) {
    if (SOMETHING.test(one.title) && AN_OFFER.test(one.said)) gone.set(one, quiet(one.said, one));
    const isUntimed = !one.start && !one.end && !one.by;
    // The school rang: that is now, and the news says so.
    if (
      isUntimed &&
      /^(?:pick up|collect|fetch|get)\b/i.test(one.title) &&
      told.news.some(({ what, place, said }) => what === "needed" && place === "school" && IS_ILL.test(said))
    )
      gone.set(one, null);
    // "She has my two from three" is from when somebody has to be with them, and they are not at hers.
    if (
      /^(?:pick up|collect|fetch|look after|get)\b/i.test(one.title) &&
      told.news.some(
        ({ what, said, from }) =>
          what === "minding" && said.includes(one.said) && !!from && minuteIn(from) === minuteIn(one.start),
      )
    )
      gone.set(one, null);
  }
  things = things.filter((one) => !gone.has(one));

  const news = told.news.map((one): ToldNews => {
    const isYou = !one.who || YOU.test(one.who),
      still = { ...quiet(one.said), why: one.why, from: one.from ?? null, until: one.until ?? null };
    if (isLettingDown(one) && ["cannot", "minding", "needed", "off"].includes(one.what)) {
      // Unless something is with them, and only with them.
      const isTheirs = things.some(({ title }) => [...away].some((name) => isNamedIn(title, name)));
      if (!isTheirs) return still;
    }
    if (["minding", "needed", "cannot"].includes(one.what) && LOCKED_OUT.test(one.said)) {
      const who = one.with?.find((name) => !YOU.test(name)) ?? (isYou ? null : one.who);
      if (who) {
        extra.push(letIn(who, one.said));
        return still;
      }
    }
    // Somebody lets the dog out at noon. Nobody sits with it from eight to ten.
    if (one.what === "minding" && !one.from) {
      const alone = aloneUntil(one.said, things);
      if (alone && one.with?.[0]) {
        extra.push(letOut(one.with[0], one.said, alone.at));
        return still;
      }
    }
    // The fridge works again when whoever repairs it is done.
    if (one.what === "off" && !one.until) {
      const repair = things.find(
        ({ key, title, end }) =>
          !!end &&
          !one.things?.includes(key) &&
          REPAIR.test(title) &&
          title
            .split(/\s+/)
            .some(
              (word) =>
                word.length > 2 && !REPAIR.test(word) && one.said.toLowerCase().includes(word.toLowerCase()),
            ),
      );
      if (repair) return { ...one, until: repair.end ?? null };
    }
    if (one.what === "cannot" && isYou) {
      if (CANT_GET_OUT.test(`${one.said} ${one.why}`)) return { ...one, place: "home", where: null };
      if (LIFTING.test(one.said) && !one.things?.length) {
        const heavy = things.filter(({ title }) => HEAVY.test(title)).map(({ key }) => key);
        return heavy.length ? { ...one, things: heavy } : still;
      }
    }
    return one;
  });
  return {
    ...told,
    people: told.people.map((one) =>
      isAway(one.name) || A_TRADE.test(one.name.trim()) ? { ...one, helps: false } : one,
    ),
    things: [...things, ...extra],
    news: [...news, ...[...gone.values()].flatMap((one) => one ?? [])],
  };
}

/** Whether they come to where you work while you work there. */
export const comesBy = ({ title, place }: Pick<ToldThing, "title" | "place">) =>
  place === "work" && COMES_BY.test(title);

const lasts = ({ start, end }: ToldThing) => (minuteIn(end) ?? 0) - (minuteIn(start) ?? Infinity);
/** "Your flatmate", and Tom is Tom. */
const called = (who: string, said: string) => {
  const name = bareName(who),
    asWritten = new RegExp(literal(name), "i").exec(said)?.[0] ?? name;
  return /^\p{Lu}/u.test(asWritten) ? asWritten : null;
};
const letIn = (who: string, said: string): ToldThing => ({
  key: `let-in-${bareName(who).replaceAll(" ", "-")}`,
  said,
  title: `Let ${called(who, said) ?? `your ${bareName(who)}`} in`,
  place: "home",
});
const letOut = (who: string, said: string, at: number): ToldThing => ({
  key: `let-out-${bareName(who).replaceAll(" ", "-")}`,
  said,
  title: `Let ${called(who, said) ?? `the ${bareName(who)}`} out`,
  place: "home",
  start: written(at),
  end: written(at + 20),
});
