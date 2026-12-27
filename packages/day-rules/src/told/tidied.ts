import { kindOf } from "../kinds.ts";
import { literal } from "../literal.ts";
import { isAction } from "../words.ts";
import { bareName, sharesAWord } from "./amiss.ts";
import { meant } from "./meant.ts";
import { isOffer } from "./offer.ts";
import { minuteIn } from "./told.ts";
import { Words } from "./words.ts";
import type { Told, ToldNews, ToldPerson, ToldThing } from "./told.ts";

const SOON = 3 * 60,
  HALF_DAY = 12 * 60,
  NOON = 12 * 60;
const AS_A_JOB = /^(?:work(?:ing)?|be(?:ing)?) (?:as (?:an? |the )?\S|(?:at|on) .*\bjobs?$)/i;
/** Not a child, whatever the reader makes of it. */
const ANIMAL =
  /\b(?:cows?|calf|calves|sheep|lambs?|horses?|pony|ponies|pigs?|goats?|hens?|chickens?|dogs?|pup(?:py|pies|s)?|cats?|kittens?|rabbits?|hamsters?)$/i;
/** "Head chef.", "Mom of 3.", "band stuff:" */
const HEADING = /^\s*(?<said>[^.,:;!?\n]{3,40}?)\s*[.:\n]/;
const ON_THE_WAY =
    /^(?:(?:take|get|catch|book|order) )?(?:an? |the |your |my )?(?:accessible )?(?:bus|taxi|cab|uber|train|tube|tram|coach) (?:to|for) (?:the )?(?<to>.+)$/i,
  BY_THE_CLOCK = /\b(?:bus|train|tube|tram|coach)\b/i;
const STRIKE = /\bstrikes?\b|\b(?:no|cancelled) (?:trains?|bus(?:es)?)\b/i;
/** "3 jobs", next to all three of them, and a car that somebody has. */
const NOTHING_TO_DO =
  /^(?:(?:\d+|two|three|four|five|six) (?:jobs|visits|clients|customers|appointments|meetings|things|calls|lessons|classes)|(?:the |your |my |our )?(?:big )?(?:car|van))$/i;
/** "Mom of 3" with a three that somebody took for an hour. */
const A_PARENT = /^(?:an? )?(?:single |busy )?(?:mom|mum|mother|dad|father|parent)(?: of\b.*)?$/i;
/** He sleeps after his night shift. That is his, and says from when he is there. */
const THEIR_REST =
  /\b(?:asleep|sleeps?|sleeping|(?:night|day|late|early) ?shifts?|on shift|work$|at work|work(?:s|ing)? late|working)\b/i;
const TAXI = /^(?:[a-z-]+ )?(?:taxi|cab|uber)(?: ride)?$/i;
/** "Home by 3:45" is from when they are there. */
const THERE_FROM =
  /\b(?:(?:home|back|free|around|there) (?:by|at|from|after)|(?:asleep|sleeping|sleeps|working|at work|in bed|busy|away) (?:until|till?|'til)) (?:about |around )?(?<hour>\d{1,2}(?:[:.]\d\d)?)/gi;
const BRING_TO = /^(?:take|bring|drive|drop)\b.* (?:to|at) /i,
  FETCH_FROM = /^(?:pick up|collect|fetch|drive|bring)\b.* from /i;

/** What a dead laptop or a phone that is gone does nothing to. */
const DEVICE = /\b(?:laptop|computer|phone|internet|wi-?fi|broadband)\b/i;
/** The lift of the house, and not one that somebody gives you. */
const NO_LIFT =
  /\b(?:lift|elevator)\b(?! to\b).*\b(?:broken|broke|out of order|stuck|not working|(?:is|are|went) (?:down|out))\b/i;
/** Dave hurt his ankle, and he has the other team. */
const THEIR_OWN_THING =
  /\b(?:the other|another|(?:his|her|their)(?: own)?) (?:team|class|group|shift|table|half|lot)\b/i;
const OFFERS =
  /\b(?:helps?|helping|free|around|offered|happy to|willing|can|could|might|will|would|says? (?:she|he|they))\b/i;
/** They said of this person that they could do something. */
const offers = (text: string, name: string) =>
  text
    .split(/[.;!?\n]+/)
    .some((one) => new RegExp(`\\b${literal(bareName(name))}\\b`, "i").test(one) && OFFERS.test(one));
/** The Harris table is a table, and nobody called Harris comes to help. */
function isOnlyAThing(text: string, name: string): boolean {
  const said = `(?<![\\p{L}])${literal(name)}(?![\\p{L}'’])`,
    all = text.match(new RegExp(said, "gu")) ?? [];
  return (
    /^\p{Lu}\p{Ll}+$/u.test(name) &&
    all.length > 0 &&
    all.length === (text.match(new RegExp(`\\bthe ${said}(?= \\p{Ll})`, "giu")) ?? []).length
  );
}
const A_CUSTOMER = /^(?:old |young )?(?:mr|mrs|ms|miss)\.? /i;
const ONLY_WHILE =
  /\b(?:has|have|is (?:home|around|free|there|back))\b.*\b(?:but )?(?:only )?(?:until|till?|from|after) \d/i;
const FINISH = /^(?<who>(?:my |the )?[\p{L}]+) (?:finish(?:es)?|ends?|gets? out of|out of) school$/iu;
const lower = (who: string) =>
  /^(?:My|The|Kids?|Children|Boys?|Girls?|Son|Daughter)\b/.test(who)
    ? who[0]!.toLowerCase() + who.slice(1)
    : who;
/** They let themselves in, and nobody has to stay at home for them. */
const COMES_ALONE = /^(?:my |our |the )?(?:cleaner|cleaning lady|gardener|window cleaner|dog walker)$/i;
/** "Open 8 to 4" is a day behind the counter, and not a minute with the key. */
const OPEN_ALL_DAY =
  /^(?:(?:open|run)(?: up)? |(?:work|be) (?:at|in) )(?:the |my |our )?(?<what>caf[eé]|shop|store|bakery|restaurant|bar|pub|salon|studio)$/i;
/** Whoever it belongs to can close at three. */
const IS_THEIRS =
  /\b(?:(?:i|we) (?:run|own|have|manage)|(?:my|our)(?: own)?)\b[^.,;!?\n]{0,20}\b(?:caf[eé]|shop|store|bakery|restaurant|bar|pub|salon|studio)\b/i;
const THE_CLOCK =
  /^\W*(?:(?:ok(?:ay)?|so|well|right|hi|now|and)\W+)*it(?:['\u2019]?s| is) (?:already |now |only |just |about )?(?<at>\d{1,2}(?:[.:]\d\d)?)(?!\d)/i;
const ON_LINE = /\b(?:internet|wi-?fi|broadband)\b/i;
/** Your wife's course is where she is, and not where you go. */
const THEIR_DAY = /['\u2019]s (?:course|conference|training|trip|flight|night out|work do|offsite)$/i;
const FIX_IT = /^(?:get|fix|start|repair|sort|jump)\b.*\b(?:car|van|bike|boiler|internet|wi-?fi|power)\b/i;
/** "Receptionist late, not in till 10" is about the receptionist. */
const NOT_IN = /\b(?:late|not in|not here|not coming|isn['\u2019]?t (?:in|here)|off (?:sick|ill|today))\b/i;
const POWER = /\b(?:power|electricity)\b/i,
  ON_A_SCREEN =
    /\b(?:stand.?up|demo|meeting|call|1:1|one.to.one|sync|review|interview|presentation|webinar|zoom|teams)\b/i;
/** Whoever buys your trailer does not go to the sports day for you. */
const STRANGER =
  /\b(?:guy|buyer|seller|driver|agent|student|pupil|customer|client|receptionist|tenant|courier|inspector|examiner|c[efot]o|chair(?:man|woman)?|accountant|solicitor|lawyer|landlord|landlady|investor|professor)$/i;
const BIG_DAY = /\b(?:fair|f[eê]te|festival|market|party|wedding|gala|bazaar|fundraiser|open day|show)\b/i;
const JOBS =
    "barista|receptionist|chef|cook|waiter|waitress|colleague|coworker|assistant|manager|cashier|bartender|nurse|driver|intern",
  A_COLLEAGUE = new RegExp(`\\b(?:${JOBS})$`, "i"),
  A_COLLEAGUE_IN = new RegExp(`\\b(?:${JOBS})\\b`, "i"),
  CARER = /\b(?:child.?minder|baby.?sitter|sitter|nanny|au pair)\b(?<!\b(?:dog|cat|pet|house) ?sitter)/i;
const childOf = ({ people }: Told) => people.find(({ role }) => role === "child")?.name ?? "kids";
/** "The next one gets in at 11:20" is when you are there. */
const GETS_IN = /\b(?:gets? in|gets? there|arrives?|arriving)\b/i,
  A_RIDE = /^(?:the |next |catch |take |get )*(?:train|bus|coach|flight|plane|ferry)\b/i;
/** They sit in it themselves. */
const A_TRIP = /^(?:(?:the|my|take|catch|get) )*(?:\S+ )?(?:train|bus|coach|flight|plane|ferry|eurostar)\b/i;
const AT_TEN = / (?:at|from) \d{1,2}(?:[:.]\d\d)? ?(?:am|pm)?$/i;
/** "Cleaner comes" is the cleaner. */
const COMES = /(?<=\S) (?:comes?|arrives?|(?:is )?coming)(?: (?:over|round|by|home))?$/i;
/** A tractor takes nobody to school. */
const NO_CAR = /\b(?:tractor|digger|forklift|mower|combine|quad|trailer)\b/i;
/** The guests are at the party that you give for them, from the first minute to the last. */
const GUESTS = /^(?:the )?guests\b/i,
  A_PARTY = /\b(?:party|shower|dinner|lunch|brunch|barbecue|bbq|drinks|birthday|host(?:ing)?)\b/i;
const AN_ACT =
  /^(?:the )?(?:clown|magician|entertainer|face painter|puppet show|bouncy castle|speeches|cake cutting)$/i;
const alone = (title: string) => title.toLowerCase().replace(/^(?:my|our|the) /, "");
const LITTLE = /^(?:with|and|the|an?|for|my|your|at|of)$/;
const bare = (title: string) =>
  title
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word && !LITTLE.test(word))
    .sort()
    .join(" ");

const isTimed = ({ start, end, by }: ToldThing) =>
  (minuteIn(start) ?? minuteIn(end) ?? minuteIn(by)) !== null;
const isSameHour = (said: string, at: string) => {
  const [hour = 0, minute = 0] = said.split(":").map(Number);
  return (minuteIn(at) ?? -1) % HALF_DAY === (hour * 60 + minute) % HALF_DAY;
};
/** Both are about bringing the same person to the same place. */
export const isSameTrip = (one: ToldThing, two: ToldThing) =>
  one !== two && one.place === two.place && (one.with ?? []).some((name) => two.with?.includes(name));
/** Taken there, and picked up again later by the same hands. */
export const isDropped = (told: ToldThing, all: readonly ToldThing[]) =>
  BRING_TO.test(told.title) &&
  !told.end &&
  all.some((one) => FETCH_FROM.test(one.title) && isSameTrip(one, told));
export const isFetchedAgain = (told: ToldThing, all: readonly ToldThing[]) =>
  FETCH_FROM.test(told.title) &&
  all.some((one) => BRING_TO.test(one.title) && !one.end && isSameTrip(one, told));

const isTheirJob = ({ title, start, end }: ToldThing, text: string) =>
  title.toLowerCase() === HEADING.exec(text)?.groups?.said?.toLowerCase() &&
  (minuteIn(end) ?? 0) - (minuteIn(start) ?? 0) >= SOON;
/** "Shift 7 till 11" is over at eleven in the morning, not at night. */
const SEVEN_TILL_ELEVEN =
  /(?<![\d:.])(\d{1,2}) ?(?:-|to|till|til|until) ?(\d{1,2})(?![\d:.]| ?(?:[ap]\.?m|at night|in the evening|tonight))/i;
const sameHalf = ({ said, start, end }: ToldThing) => {
  const [, from, till] = SEVEN_TILL_ELEVEN.exec(said)!.map(Number),
    starts = minuteIn(start),
    ends = minuteIn(end);
  return starts === from! * 60 && ends === (till! + 12) * 60 && till! > from!
    ? `${String(till).padStart(2, "0")}:00`
    : end;
};
/** "She has my two from three" */
const MY_TWO =
  /^(?:my |the |our |your )?(?:two|three|four|[234]|both|little ones?|lot)(?: kids| children)?$/i;
const SENT_HOME =
  /\b(?:temperature|fever|sick|ill|poorly|unwell|throwing up|vomit\w*|(?:can['’]?t|cannot) (?:go back|stay)|sent home)\b/i;
const TO_THE_VET =
    /^(?!(?:drive|walk|trip|ride|way|back|bus|train|taxi|go|run|cab|off)\b)((?:the )?\p{L}+)(?: \([^)]*\))? to (?:the )?(vets?|groomers?|kennels?|cattery)\b.*$/iu,
  A_TOW =
    /^(?:(?:the )?(?:garage|breakdown|recovery|tow)\b.*\btow(?:s|ing|ed)?\b.*|tow(?:ing)?(?: (?:the|my|your))? (?:car|van)(?: (?:pick ?up|to the garage))?|car (?:is )?tow(?:ed|ing)?|(?:car )?tow)$/i;
/** "Collect Mum from hospital anytime", "Lunch with Sarah across town" and "Van at 8": where and when stand next to it. */
const inFewer = (one: ToldThing) => {
  const title = one.title
      .replace(/ [\u2013\u2014] /g, ", ")
      // "Biscuit (cat) to the vet" is something that somebody does, and so is handing over the car.
      .replace(TO_THE_VET, "Take $1 to the $2")
      .replace(A_TOW, "Tow truck")
      .replace(/ (?:anytime|any time|across town|at mine|at some point)(?: today)?$/i, ""),
    timed = isTimed(one) ? title.replace(AT_TEN, "") : title;
  return PLAYS_AT.exec(title)?.groups?.what ?? (isAction(title) ? title : timed.replace(COMES, ""));
};
/** "Play piano at daughter's recital" */
const PLAYS_AT =
  /^play (?:the )?(?:piano|guitar|violin|cello|drums|organ|flute|trumpet) (?:at|for|in) (?<what>.+)$/i;
/** "Power cut till 1" began before anybody wrote it down. */
const isOnlyTill = ({ said, from, until }: ToldNews) =>
  !!from &&
  !!until &&
  /\b(?:un)?till?\b/i.test(said) &&
  !/\b(?:from|since|after|between)\b/i.test(said) &&
  !new Words(said).hours().has(minuteIn(from)! % HALF_DAY);
const kids = (name: string) => (MY_TWO.test(name) ? "kids" : name);

/** "6:00 I finish the night shift": that is when it is over, and not when it begins. */
function comesOff(one: ToldThing): Partial<ToldThing> {
  const what = COMES_OFF.exec(one.title)?.groups?.what;
  if (!what) return {};
  const title = what[0]!.toUpperCase() + what.slice(1);
  return one.start && !one.end ? { title, start: null, end: one.start } : one.end || one.by ? { title } : {};
}
const COMES_OFF =
  /^(?:finish(?:ing)?|end|come off|get off|getting off) (?:the |my |a )?(?<what>(?:(?:first|second|last|night|day|early|late|morning|evening) )*(?:shift|nights)\b.*)$/i;

/**
 * A reader writes down everything as something to do. "Head chef." is who is talking, the taxi to the hospital is the way there,
 * and while Dad is at his dialysis nobody sits next to him who only drives him. None of that is lost: it stays as words that
 * change nothing.
 */
export function tidied(text: string, said: Told): Told {
  const read = meant(text, said);
  const given: Told = {
    ...read,
    people: read.people.map((one) => (MY_TWO.test(one.name) ? { ...one, name: "kids", role: "child" } : one)),
    news: read.news.map((one) => ({
      ...one,
      ...(one.with ? { with: one.with.map(kids) } : {}),
      from: isOnlyTill(one) ? null : one.from,
    })),
    things: read.things.map((one) => ({
      ...one,
      ...(one.with ? { with: one.with.map(kids) } : {}),
      ...(SEVEN_TILL_ELEVEN.test(one.said) ? { end: sameHalf(one) } : {}),
      ...comesOff(one),
      // "Barber. booked 10 to 6." is not in the chair.
      ...(isTheirJob(one, text)
        ? { title: `${one.title} work`, place: "work" as const }
        : { title: inFewer({ ...one, ...comesOff(one) }) }),
    })),
  };
  const hours = new Words(text).hours();
  /** Jonas is ill, and the bakery opens. */
  const isMissedAtWork = ({ title, who }: ToldThing, name: string) =>
    /^(?:work\b|shift\b|open\b|run the\b|keep\b)/i.test(title) &&
    (!who || /^(?:you|me|i)$/i.test(who)) &&
    given.news.some((news) => news.what === "cannot" && news.who === name);
  const told: Told = {
    ...given,
    people: [
      ...given.people.filter(
        ({ name }) =>
          !ANIMAL.test(name) &&
          !COMES_ALONE.test(name) &&
          !isOnlyAThing(text, name) &&
          // "Vet nurse." is who is talking.
          HEADING.exec(text)
            ?.groups?.said?.toLowerCase()
            .replace(/^i(?:['\u2019]?m| am) (?:an? )?/, "") !== name.toLowerCase(),
      ),
      // The pup needs somebody, and fetches no parcels.
      ...[
        ...new Set(
          given.news.flatMap(({ with: needy }) => (needy ?? []).filter((name) => ANIMAL.test(name))),
        ),
      ].map((name) => ({ name, role: "adult" as const, side: "home" as const, helps: false })),
      ...[
        ...new Set(given.things.flatMap(({ title }) => (COMES_ALONE.test(title) ? [alone(title)] : []))),
      ].map((name) => ({ name, role: "adult" as const, side: "home" as const, helps: false })),
    ],
    things: given.things.map((one) => {
      const start = minuteIn(one.start),
        end = minuteIn(one.end);
      // "Night shift till 7:30" is over in the morning. A reader who adds when it began puts it in the next night.
      const isLastNight =
        start !== null &&
        end !== null &&
        start > end &&
        end <= NOON &&
        !hours.has(start % HALF_DAY) &&
        hours.has(end);
      const counter = OPEN_ALL_DAY.exec(one.title)?.groups?.what,
        isAllDay = start !== null && end !== null && end - start >= SOON;
      // What needs the internet that is down happens on a screen, at whichever desk that stands.
      const isOnScreen =
        one.place === "home" &&
        given.news.some(
          ({ what, said, things }) =>
            what === "off" &&
            (ON_LINE.test(said) || (POWER.test(said) && ON_A_SCREEN.test(one.title))) &&
            things?.includes(one.key),
        );
      return {
        ...one,
        ...(isLastNight ? { start: null } : {}),
        ...(isOnScreen ? { place: "online" as const, where: null } : {}),
        ...(counter && isAllDay
          ? {
              title:
                IS_THEIRS.test(text) && !/^work/i.test(one.said)
                  ? `Keep the ${counter.toLowerCase()} open`
                  : `Work at the ${counter.toLowerCase()}`,
            }
          : {}),
        ...(A_RIDE.test(one.title) && GETS_IN.test(one.said) && one.start && !one.end
          ? { start: null, end: one.start }
          : {}),
        ...(COMES_ALONE.test(one.title) ? { who: alone(one.title) } : {}),
        // "Kids finish school 3.10" is when somebody is at the gate.
        ...(/^(?:pick|fetch|collect)/i.test(one.title) || !FINISH.test(one.title)
          ? {}
          : { title: `Pick up ${lower(FINISH.exec(one.title)!.groups!.who!)} from school`, end: null }),
        ...(one.with
          ? { with: one.with.filter((name) => !ANIMAL.test(name) && !isMissedAtWork(one, name)) }
          : {}),
      };
    }),
  };
  const heading = HEADING.exec(text)?.groups?.said?.toLowerCase(),
    all = told.things,
    isFull = all.filter(isTimed).length > 1;
  const isHeading = (one: ToldThing) =>
    (isFull && A_PARENT.test(one.title)) ||
    (isFull &&
      !isTimed(one) &&
      (AS_A_JOB.test(one.title) ||
        NOTHING_TO_DO.test(one.title) ||
        (one.said.toLowerCase().replace(/[\s.:]+$/, "") === heading &&
          !isAction(one.title) &&
          kindOf(one.title) === null)));
  /** "Dinner guests" and "Dinner with guests", both at half past six. */
  const isSaidTwice = (one: ToldThing, i: number) =>
    isTimed(one) &&
    all
      .slice(0, i)
      .some(
        (two) =>
          bare(two.title) === bare(one.title) &&
          minuteIn(two.start ?? two.by) === minuteIn(one.start ?? one.by) &&
          (two.with ?? []).join() === (one.with ?? []).join(),
      );
  /** The clown comes to the party, and so are you there. */
  const isActAtTheParty = (one: ToldThing) =>
    AN_ACT.test(one.title) &&
    all.some((two) => {
      const [at, from, until] = [one.start, two.start, two.end].map(minuteIn);
      return two !== one && A_PARTY.test(two.title) && !!at && !!from && !!until && at >= from && at < until;
    });
  const isWithTheParty = (one: ToldThing) =>
    GUESTS.test(one.title) &&
    all.some(
      (two) =>
        two !== one &&
        !GUESTS.test(two.title) &&
        A_PARTY.test(two.title) &&
        minuteIn(two.start) !== null &&
        minuteIn(two.start) === minuteIn(one.start) &&
        (!one.end || !two.end || minuteIn(two.end) === minuteIn(one.end)),
    );
  const words = (title: string) => bare(title).split(" ");
  /** "Take Gran" without an hour, next to the drive with her that they said it about. */
  const isPartOf = (one: ToldThing) =>
    !isTimed(one) &&
    all.some(
      (two) =>
        two !== one &&
        isTimed(two) &&
        two.said.includes(one.said) &&
        words(one.title.replace(/^\S+ /, "")).some((word) => words(two.title).includes(word)),
    );
  /** "Church by 1:30", and the drive there by 1:30 with somebody in the car. */
  const isTheirArrival = (one: ToldThing) =>
    !one.start &&
    !!one.by &&
    !one.with?.length &&
    /^(?:the )?\S+$/i.test(one.title) &&
    all.some((two) => two !== one && two.by === one.by && two.place === one.place && !!two.with?.length);
  /** What is broken is news. Whether anybody repairs it today is up to them. */
  const isTheNews = (one: ToldThing) =>
    !isTimed(one) && FIX_IT.test(one.title) && told.news.some(({ said }) => said.includes(one.said));
  /** "ok its 9.30" is what the clock says, and nothing to do. */
  const isTheClock = (one: ToldThing) => {
    const at = THE_CLOCK.exec(one.said)?.groups?.at?.replace(".", ":"),
      hour = one.start ?? one.by;
    return !!at && !!hour && !one.end && isSameHour(at, hour) && !sharesAWord(one.title, one.said);
  };
  /** Bo is ill and has to be fetched by eleven. Then nobody fetches him again at half past five. */
  const isFetchedAlready = (one: ToldThing) => {
    const fetches = /^(?:pick up|fetch|collect|get) (?<who>.+)$/i,
      whom = fetches.exec(one.title)?.groups?.who?.toLowerCase(),
      at = ({ start, by }: ToldThing) => minuteIn(start ?? by);
    return (
      !!whom &&
      SENT_HOME.test(text) &&
      all.some(
        (two) =>
          two !== one &&
          fetches.exec(two.title)?.groups?.who?.toLowerCase() === whom &&
          at(two) !== null &&
          at(one) !== null &&
          at(two)! < at(one)!,
      )
    );
  };
  const isNotIn = (one: ToldThing) =>
    NOT_IN.test(one.said) &&
    !one.end &&
    kindOf(one.title) === null &&
    new RegExp(`^(?:my |our |the )?${literal(one.title)}\\b`, "i").test(one.said.trim());
  /** "Rosa starts at 9" is when Rosa is there. */
  const isTheirStart = (one: ToldThing) =>
    /^(?:the |my |our )?\S+ (?:(?:starts?|begins?|clocks in)$|(?:has|have|watches|minds|looks after|takes) )/i.test(
      one.title,
    ) &&
    !one.end &&
    told.people.some(
      ({ name, role }) =>
        role === "adult" && one.title.toLowerCase().startsWith(bareName(name).toLowerCase()),
    );
  /** "Childminder just texted, she's sick" is news about her. Seeing her was never on the list. */
  const isOnlyThem = (one: ToldThing) =>
    told.people.some(({ name }) => bare(name) === bare(one.title)) &&
    told.news.some(({ said, what }) => what !== "nothing" && said.trim() === one.said.trim());
  const isTheirRest = (one: ToldThing) =>
    (THEIR_REST.test(one.title) || THEIR_DAY.test(one.title)) &&
    !(one.start && one.end) &&
    told.people.some(
      ({ name, role }) =>
        role === "adult" &&
        (one.who === name || (one.with?.includes(name) && bare(one.title).includes(bare(name)))),
    );
  /** Your brother has the big car until one. That is until when he can help. */
  const isTheirCar = (one: ToldThing) =>
    !!one.who && !/^(?:you|me|i)$/i.test(one.who) && NOTHING_TO_DO.test(one.title);
  const isWhileTheyAreThere = (one: ToldThing) => {
    const start = minuteIn(one.start),
      end = minuteIn(one.end);
    return (
      start !== null &&
      end !== null &&
      all.some((there) => isDropped(there, all) && isSameTrip(there, one) && !FETCH_FROM.test(one.title))
    );
  };
  /** What they are on their way to with it. */
  const goalOf = (one: ToldThing) => {
    const to = ON_THE_WAY.exec(one.title)?.groups?.to?.toLowerCase(),
      start = minuteIn(one.start) ?? minuteIn(one.by);
    // A train at 9:10 is something to catch.
    if (!to && TAXI.test(one.title) && start !== null)
      return all.find((goal) => {
        const at = minuteIn(goal.start);
        return goal !== one && at !== null && at > start && at - start <= SOON / 2;
      });
    if (!to || (start !== null && BY_THE_CLOCK.test(one.title))) return undefined;
    return all.find((goal) => {
      const at = minuteIn(goal.start) ?? minuteIn(goal.by);
      return (
        goal !== one &&
        at !== null &&
        (start === null || (at >= start && at - start <= SOON)) &&
        [goal.place, goal.title, goal.where ?? ""].some(
          (word) => word && (to.includes(word.toLowerCase()) || word.toLowerCase().includes(to)),
        )
      );
    });
  };

  /** Somebody who was to come to a big day cancelled, and not the day. */
  const isWithoutThem = ({ said, things }: ToldNews) =>
    /\b(?:cancell?ed|bailed|pulled out|dropped out|can['\u2019]?t (?:come|make it)|not coming)\b/i.test(
      said,
    ) &&
    told.people.some(
      ({ name }) =>
        said.toLowerCase().includes(bareName(name).toLowerCase()) &&
        all.every(
          (one) => !things?.includes(one.key) || !words(one.title).some((word) => words(name).includes(word)),
        ),
    ) &&
    all.some((one) => things?.includes(one.key) && BIG_DAY.test(one.title));
  const heard = (one: ToldNews): ToldNews => {
    // "My train is late, so I arrive at 13:00" is when they get off it.
    if (
      one.what === "newTime" &&
      one.from &&
      !one.until &&
      /\b(?:arriv(?:es?|ing|al)|gets? (?:in|there)|lands?)\b/i.test(one.said) &&
      !/\b(?:leaves?|departs?|departure|sets? off)\b/i.test(one.said) &&
      all.some(({ key, title }) => one.things?.includes(key) && A_TRIP.test(title))
    )
      return { ...one, from: null, until: one.from };
    if (one.what === "noRide" && NO_CAR.test(one.said) && !/\b(?:car|van|bus|train)s?\b/i.test(one.said))
      return { said: one.said, why: one.why, what: "nothing" };
    // The barista who is ill is at home in bed, and nobody at the cafe looks after them. When it is the childminder, the
    // children are who needs somebody.
    if (one.what === "minding") {
      const said = [...(one.with ?? []), one.who ?? ""].filter(Boolean),
        isTheirs = !said.length || said.every((name) => A_COLLEAGUE.test(name) || CARER.test(name));
      if (isTheirs && CARER.test(one.said)) return { ...one, who: null, with: [childOf(told)] };
      if (isTheirs && A_COLLEAGUE_IN.test(one.said)) return { said: one.said, why: one.why, what: "nothing" };
    }
    // Somebody has a charger to lend. The laptop is fine.
    if (/\b(?:borrow|lend|spare|has|have|got)\b.*\bcharger\b/i.test(one.said))
      return { said: one.said, why: one.why, what: "nothing" };
    // Whoever is on call can't be asked, and that is all it is.
    if (
      one.what === "cannot" &&
      /\bon.?call\b/i.test(one.said) &&
      one.who &&
      !/^(?:you|me|i)$/i.test(one.who)
    )
      return { said: one.said, why: one.why, what: "nothing" };
    // Without the face painter it is still a school fair.
    if (one.what === "off" && isWithoutThem(one)) return { said: one.said, why: one.why, what: "nothing" };
    // She is alone since the operation, and was yesterday.
    if (one.what === "minding" && /\balone\b.*\b(?:since|for (?:weeks|months|years))\b/i.test(one.said))
      return { said: one.said, why: one.why, what: "nothing" };
    if (
      one.what !== "nothing" &&
      THEIR_OWN_THING.test(one.said) &&
      one.who &&
      !/^(?:you|me|i)$/i.test(one.who)
    )
      return { said: one.said, why: one.why, what: "nothing" };
    // "My brother has the big car but only until 1" is until when he can help.
    if (
      one.what !== "nothing" &&
      one.what !== "needed" &&
      ONLY_WHILE.test(one.said) &&
      people.some(
        ({ name, helps, from, until }) =>
          helps !== false && (from || until) && one.said.toLowerCase().includes(bareName(name).toLowerCase()),
      )
    )
      return { said: one.said, why: one.why, what: "nothing" };
    if (one.what === "noRide" && NO_LIFT.test(one.said)) return { ...one, what: "off" };
    if (!DEVICE.test(one.said) || !one.things?.length) return one;
    const things = one.things.filter((key) => all.find((thing) => thing.key === key)?.place !== "food");
    return things.length ? { ...one, things } : one;
  };
  const goals = new Map<string, string>(),
    quiet: ToldNews[] = [],
    things: ToldThing[] = [];
  for (const [i, one] of all.entries()) {
    const goal = goalOf(one);
    if (goal) goals.set(one.key, goal.key);
    if (
      goal ||
      isHeading(one) ||
      isSaidTwice(one, i) ||
      isWithTheParty(one) ||
      isActAtTheParty(one) ||
      isTheirRest(one) ||
      isTheirStart(one) ||
      isOnlyThem(one) ||
      isPartOf(one) ||
      isTheirArrival(one) ||
      isFetchedAlready(one) ||
      isTheNews(one) ||
      isNotIn(one) ||
      isTheClock(one) ||
      isTheirCar(one) ||
      isWhileTheyAreThere(one)
    )
      quiet.push({ what: "nothing", said: one.said, why: one.said });
    else
      things.push({
        ...one,
        end: one.end ?? all.find((two) => isWithTheParty(two) && two.start === one.start)?.end ?? null,
      });
  }
  const thereFrom = [...text.matchAll(THERE_FROM)].map(({ groups }) => groups!.hour!.replace(".", ":"));
  // The examiner's train is late, and the examiner picks up nobody's mum.
  const strangers: ToldPerson[] = told.news.flatMap(({ who }) =>
    who &&
    STRANGER.test(who) &&
    !told.people.some(({ name }) => bareName(name).toLowerCase() === bareName(who).toLowerCase())
      ? [{ name: who, role: "adult" as const, side: "work" as const, helps: false }]
      : [],
  );
  const everybody: readonly ToldPerson[] = [...told.people, ...strangers];
  const people = everybody.map((one) => {
    // "Son can help after school": old enough for that.
    if (
      one.role === "child" &&
      one.helps === true &&
      new RegExp(`\\b${literal(bareName(one.name))}\\b (?:can|could|will|might|offered)\\b`, "i").test(text)
    )
      return { ...one, role: "adult" as const };
    // Mrs Okafor waits for her wardrobe. She fetches nobody from school, unless they said that she could.
    if (A_CUSTOMER.test(one.name) && !offers(text, one.name)) return { ...one, helps: false };
    // Mr Reid has a leaking tap. He does not fix the boiler of Mrs Patel.
    if (one.helps !== true && STRANGER.test(one.name)) return { ...one, helps: false };
    if (one.side === "work" && one.helps === undefined && A_CUSTOMER.test(one.name))
      return { ...one, helps: false };
    return one.until && !one.from && thereFrom.some((hour) => isSameHour(hour, one.until!))
      ? { ...one, from: one.until, until: null }
      : one;
  });
  const news = told.news.map((given): ToldNews => {
    const one = heard(given);
    if (!one.things?.some((key) => goals.has(key))) return one;
    const about = [...new Set(one.things.map((key) => goals.get(key) ?? key))];
    return { ...one, things: about, ...(STRIKE.test(one.said) ? { what: "noRide", minutes: null } : {}) };
  });
  // "Would your mum do it?" The plans ask her.
  const questions = told.questions
    .filter(({ about }) => !isOffer({ ...told, people }, about))
    .map((one) => ({
      ...one,
      answers: one.answers.map((answer) =>
        answer.news ? { ...answer, news: answer.news.map(heard) } : answer,
      ),
    }));
  const offered = told.questions
    .filter(({ about }) => isOffer({ ...told, people }, about))
    .map(({ about }): ToldNews => ({ what: "nothing", said: about, why: about }));
  if (!quiet.length && !all.some(isWithTheParty))
    return { ...told, people, questions, news: [...news, ...offered] };
  // The words are used twice when the way and the goal stand in one sentence. That is no reason to say them again.
  return { ...told, people, things, questions, news: [...news, ...offered, ...quiet] };
}
