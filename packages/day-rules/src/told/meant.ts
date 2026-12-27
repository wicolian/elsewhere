import { literal } from "../literal.ts";
import { upper } from "../words.ts";
import { bareName } from "./amiss.ts";
import { hurried } from "./hurried.ts";
import { minuteIn } from "./told.ts";
import type { Told, ToldNews, ToldThing } from "./told.ts";

// People who write in a hurry leave out what everybody knows. A reader takes every word for something that went wrong, or for
// something to do. This says what was meant.

const NOON = 12 * 60,
  EVENING = 18 * 60;
const FETCHED_FOR =
  /^(?:pick up|collect|get|fetch|buy) (?:my |our )?(?<who>\p{L}+(?: \p{L}+)?)['’]s (?!friend|kid|son|daughter|boy|girl|mum|mom|dad)\p{L}/iu;
const YOU = /^(?:you|me|i|myself)$/i;
/** "Off nights at 6", "back in at 10 pm". */
const A_SHIFT =
  /^(?:(?:get |come |finish )?off (?:shift|work|nights?|duty)|(?:the |my )?nights?(?: shift)?|(?:go |be )?back (?:in|on|at work)(?: (?:for|at|to|on) (?:the )?(?:nights?|work|shift|ward|duty))?)$/i;
const BACK_ON = /\bback (?:on|in)\b|\bon (?:tonight|nights?)\b|\bnight ?shift\b/i;
/** "Landlord looks at the leak" is a visit. Whoever is home for it only opens the door. */
const A_VISIT = new RegExp(
  `^(?:the |my |our )?(?<who>(?:landlord|landlady|plumber|electrician|engineer|surveyor|inspector|builder|joiner|roofer|decorator|cleaner|gardener|(?:gas|boiler|repair|delivery) ?(?:man|guy|person)))s? (?:(?:is |are )?(?:coming|looking|checking|fixing|visiting)|comes?|looks?|checks?|fix(?:es)?|repairs?|visits?|inspects?|reads?|measures?|installs?|services?)\\b.*$`,
  "i",
);
const SICK_CHILD = /^(?:the |my |our )?(?:baby|little one|toddler)(?:['’]s)? (?:naps?|sleeps?)$/i;
/** "Mom's car won't start" keeps Mom at home, and nobody else. */
const THEIR_CAR = /\b(?:her|his|their|\p{L}+['’]?s) (?:own |old )?(?:car|van|truck)\b/iu,
  OUR_CAR = /\b(?:my|our|the|family) (?:own |old )?(?:car|van|truck)\b/i;
/** The trains are on strike, and so they drive. */
const SO_I_DRIVE =
  /\b(?:so|then|will|['’]ll|have to|must|gotta|need to) (?:\S+ ){0,3}?(?:take|taking|use) (?:the|my|our) (?:car|van)\b/i;
/** "She said noon first, but then five" */
const TAKEN_BACK = /\b(?:originally|at first|no wait|wait no|but then|scratch that|i mean|correction)\b/i;
const NO_DELAY =
  /\b(?:no delays?|(?:can(?:no|['’])?t|mustn['’]?t|must not) (?:be late|overrun|run (?:over|late)|slip))\b/i;
const MOVED = /\b(?:moved|pushed|brought|resched\w+|switched|changed|bumped)\b/i,
  STAYS = /\b(?:can(?:no|['’])?t|cannot|won['’]?t) (?:be )?(?:mov|miss|chang|resched)/i;

const quiet = ({ said, why }: Pick<ToldNews, "said" | "why">): ToldNews => ({ what: "nothing", said, why });

export function meant(text: string, told: Told): Told {
  const shiftOf = (one: ToldThing): string | null => {
    const start = minuteIn(one.start),
      end = minuteIn(one.end) ?? minuteIn(one.by);
    // "I'm back on at 7 pm", and somebody calls that "Work".
    const isBackOn = /^(?:work|(?:on |start )?shift)$/i.test(one.title.trim()) && BACK_ON.test(one.said);
    if (!A_SHIFT.test(one.title.trim()) && !isBackOn) return null;
    if (start === null && end !== null && end < NOON) return "Last night's shift";
    return start !== null && start >= EVENING ? "Tonight's shift" : null;
  };
  /** Whoever is home with a child all day is there for the nap as well. */
  const isInTheMinding = (one: ToldThing) =>
    SICK_CHILD.test(one.title) && told.news.some(({ what }) => what === "minding");
  /** The clinic moved it once, so the clinic can be asked again. */
  const isMovable = (one: ToldThing) =>
    one.place === "clinic" &&
    !STAYS.test(one.said) &&
    told.news.some(
      ({ said, things }) => MOVED.test(said) && (things?.includes(one.key) || one.said.includes(said)),
    );

  const isIll = told.news.some(({ what, who }) => what === "cannot" && (!who || YOU.test(who))),
    isTonight = (shift: string) => shift.startsWith("Tonight");
  /** Connie does not have to come along to fetch Connie's prescription. */
  const isForThem = ({ title, with: all }: ToldThing) => {
    const whose = FETCHED_FOR.exec(title)?.groups?.who?.toLowerCase();
    return all?.length === 1 && whose === bareName(all[0]!).toLowerCase();
  };
  const things = told.things.map((one): ToldThing => {
    const who = A_VISIT.exec(one.title)?.groups?.who,
      shift = shiftOf(one);
    return {
      ...one,
      ...(who ? { title: `${upper(who.toLowerCase())}'s visit` } : {}),
      // Whoever is well goes in tonight, whatever else is on.
      ...(shift
        ? { title: shift, place: "work" as const, ...(isTonight(shift) && !isIll ? { fixed: true } : {}) }
        : {}),
      ...(isMovable(one) ? { fixed: null } : {}),
      ...(isForThem(one) ? { with: null } : {}),
    };
  });

  /** "I'm at the clinic until 3:15 and can't leave" is the shift that is on the list, and nothing that went wrong. */
  const isWhereTheyAre = (one: ToldNews) =>
    one.what === "cannot" &&
    (!one.who || YOU.test(one.who)) &&
    !!one.until &&
    told.things.some(
      (thing) =>
        (!thing.who || YOU.test(thing.who)) &&
        minuteIn(thing.end) === minuteIn(one.until) &&
        (thing.said.includes(one.said) || one.said.includes(thing.said)),
    );
  const heard = (one: ToldNews): ToldNews => {
    if (isWhereTheyAre(one)) return quiet(one);
    if (one.what !== "noRide") return one;
    if (SO_I_DRIVE.test(one.said)) return quiet(one);
    if (!THEIR_CAR.test(one.said) || OUR_CAR.test(one.said)) return one;
    const theirs = (one.things ?? []).filter((key) => {
      const who = things.find((thing) => thing.key === key)?.who;
      return !!who && !YOU.test(who);
    });
    return theirs.length ? { ...one, things: theirs } : quiet(one);
  };
  /** They said it themselves, or the plans know it: from when Dario is free stands with Dario. */
  const isSettled = ({ about, answers }: Told["questions"][number]) =>
    TAKEN_BACK.test(about) ||
    (told.people.some(
      ({ name, from, until }) =>
        !!(from ?? until) && new RegExp(`\\b${literal(bareName(name))}\\b`, "i").test(about),
    ) &&
      answers.every(
        ({ news, wishes }) =>
          !news?.some(({ what }) => what !== "nothing") && !wishes?.some(({ what }) => what !== "spare"),
      ));
  /** "The soloist rehearses at 12, so no delay" is theirs. It says that what is before it can't run late. */
  const theirsNext = things.filter(
    (one) =>
      NO_DELAY.test(one.said) &&
      !!one.start &&
      (one.with ?? []).some((name) =>
        new RegExp(`^(?:the |my |and |but )*${literal(bareName(name))}s? (?!and\\b)\\p{L}+s\\b`, "iu").test(
          one.said,
        ),
      ),
  );
  const before = theirsNext.map((next) =>
    things
      .filter(
        (one) => one !== next && !!one.start && !!one.end && minuteIn(one.end)! <= minuteIn(next.start)!,
      )
      .toSorted((a, b) => minuteIn(b.end)! - minuteIn(a.end)!)
      .at(0),
  );
  const gone = [...things.filter(isInTheMinding), ...theirsNext];
  /** Nobody asks Dad to run errands for his own seventieth. */
  const isTheirDay = (name: string) =>
    new RegExp(
      `\\b${literal(bareName(name))}['’]?s (?:big |surprise )?(?:\\d+(?:st|nd|rd|th)\\b(?! (?:birthday )?(?:next|last)\\b)|birthday)`,
      "i",
    ).test(text);
  return hurried({
    ...told,
    people: told.people.map((one) => (isTheirDay(one.name) ? { ...one, helps: false } : one)),
    things: things
      .filter((one) => !gone.includes(one))
      .map((one) => (before.includes(one) ? { ...one, fixed: true } : one)),
    news: [
      ...told.news.map(heard),
      // With its hours, or somebody asks where they went.
      ...gone.map(({ said, start, end }) => ({
        ...quiet({ said, why: said }),
        from: start ?? null,
        until: end ?? null,
      })),
    ],
    questions: told.questions.filter((one) => !isSettled(one)),
  });
}
