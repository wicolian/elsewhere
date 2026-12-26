// "I can't get to the office before 12", "stuck at home until 11", "the gym is shut till nine", "we have to be out of there
// by four": where somebody can't be, and until when or from when. Everywhere else the day goes on. No plan may put them there
// in those hours, so this is a block and no new time: what they do about it is for the planners.
import { kindOf } from "../kinds.ts";
import { isRide } from "../journey.ts";
import { isAhead } from "../problems.ts";
import { HOME } from "../types.ts";
import type { Minute, Thing } from "../types.ts";
import { BRINGS, MIDNIGHT, NOON } from "./clause.ts";
import type { Clause } from "./clause.ts";
import { namedIn } from "./new-times.ts";
import { isDoneThere } from "./deadline.ts";
import { timesIn } from "./times.ts";
import type { Time } from "./times.ts";

type Away = {
  side: "before" | "after";
  /** The place in their words. Empty: they named none. */
  place: string;
  /** leaves: they can't get away from home. here: they are kept where they are. shut: nobody can be there. lands: on their way. sails: their ride leaves then. flies: up there nobody can do a thing. kept: somebody needs them. at: they are nowhere else. */
  how: "gone" | "flies" | "leaves" | "here" | "shut" | "lands" | "sails" | "kept" | "at";
  /** Without a word for it in the day this may just as well be a plan. */
  isMaybe?: true;
};

const HOUR =
    "(?:(?:at|about|around|gone|past|after|nearly|almost|like|maybe|probably|at least) )*(?:\\d|noon\\b|midday\\b|half\\b|quarter\\b|(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\\b)",
  START =
    "(?:^|[,;] ?)(?:(?:and|but|so|because|cos|now|sorry|also|then|ok|oh|ugh|looks like|turns out|i think|i guess) )*",
  ADVERBS = "(?:(?:really|just|probably|definitely|also|still|even|now|only|sadly|unfortunately) )*",
  ME = `(?:(?:i|we|i'm|we're|i am|we are|i'll|we'll|i will|we will) )?${ADVERBS}`,
  NOT =
    "(?:can't|cannot|can not|won't|couldn't|will not|not|never|unable to)(?: (?:be able to|able to|going to|gonna))?",
  BE =
    "(?:be|get|getting|make it|make|making it|arrive|arriving|reach|reaching|come|coming|show up|turn up|go|going|start|do|leave|leaving)",
  PLACE = "(?<place>(?: (?!before\\b|until\\b|till\\b|after\\b|past\\b|by\\b)[^\\s,]+){0,6}?)",
  UNTIL = `(?:before|until|till) ${HOUR}`;

/** Those that say it of themselves, the most telling first. */
const BEFORE = [
  `${START}${ME}${NOT} ${ADVERBS}(?<does>${BE})${PLACE} ${UNTIL}`,
  // "Not back in the office before 9", "not home till 12"
  `${START}${ME}not(?<does>)(?<place> (?:back|there|here|in|at|home)\\b(?: (?!before\\b|until\\b|till\\b)[^\\s,]+){0,4}?) ${UNTIL}`,
  `\\b(?:earliest|soonest)(?: that)? (?:i|we)(?: can|'ll| will| could)?(?: possibly)?(?<does> ${BE})?${PLACE}(?: is|'s| would be| will be)? ${HOUR}`,
  `${START}(?:i|we)(?: can|'ll| will| could) (?:now )?only ${BE}${PLACE} (?:from|at|by|for|after|around|about) ${HOUR}`,
  `${START}(?:there's |there is )?no (?:way|chance)(?: that)? (?:i|we)(?:'m|'re|'ll| am| are| will| can)?(?<does> ${BE})?${PLACE} ${UNTIL}`,
].map((said) => new RegExp(said));
/** "The garage says 10 at the earliest" */
const AT_EARLIEST = new RegExp(
  `${START}(?:(?:the |my )?(?:garage|mechanic|breakdown \\w+|recovery|tow truck|aa|rac)\\b.*? |${ME}(?:${BE})?(?: there| in)? ?)${HOUR}\\S*(?: ?[ap]m)?,? (?:at the )?(?:very )?earliest\\b`,
);
/** "I'll get there about 12 instead of 11". By itself that is a plan, and after bad news it is what comes of it. */
const ARRIVES = new RegExp(
  `${START}(?:(?:i|we)(?:'ll| will|'m|'re| am| are)? ${ADVERBS}(?:going to |gonna )?)?(?:be|get|getting|arrive|arriving|make it|land|landing|due)(?<place>(?: (?:there|here|in|back|into work|to work|at work|to the office|at the office))?) (?:(?:at|by|for|only|not until|until|till|from|more like|closer to) )*${HOUR}`,
);
const HERE = new RegExp(
    `${START}(?:i'm|i am|we're|we are|i'll be|gonna be|still)(?: still| stuck| probably| gonna be| going to be)* (?:stuck )?here (?:until|till) ${HOUR}`,
  ),
  /** "The dog needs an x-ray, so I'm at the vet til 11" */
  AT_PLACE = new RegExp(
    `(?:^|[,;] ?|\\bso )(?:i'm|i am|we're|we are|i'll be|we'll be)(?: still| stuck| probably)* (?:at|in) (?<place>(?:the |my )?[a-z' -]+?) (?:until|till) ${HOUR}`,
  ),
  /** "I can't leave Mum alone until my sister comes at 12" */
  WITH_THEM = new RegExp(
    `\\b(?:can't|cannot|can not|won't) (?:leave|go|get out|get away)\\b[^,]* (?:until|till|before) [^,\\d]*\\b(?:comes?|gets?|is|are|arrives?|back|here|there|home)\\b[^,\\d]*${HOUR}`,
  ),
  AT_HOME = new RegExp(
    `${START}(?:i'm|i am|we're|we are|i'll be|we'll be)?(?: ?(?:still|stuck|alone|trapped|kept|needed|home))*(?: at)? ?home\\b(?: alone)?(?: with [^,]*?)? (?:until|till) ${HOUR}`,
  ),
  IS_KEPT = /\b(?:stuck|alone|trapped|kept|needed)\b/;
const SHUT = new RegExp(
  `${START}(?:the |my |our |your )?(?<place>[\\p{L}' -]+?)(?:(?:'s| is| are|'re)?(?: \\w+)? (?:closed|shut|locked)(?: up)?(?: again)? (?:until|till)|(?: (?:doesn't|don't|won't|isn't|aren't|not|does not))(?: be)? (?:open|opening|opens)(?: up)?(?: again)? (?:until|till|before)|(?: only|'s only| now) (?:open|opens|opening)(?: up)? (?:at|from|after)) ${HOUR}`,
  "u",
);
/** "The pool opens at 8 today": without a word like that it is what they do every day. */
const OPENS = new RegExp(
    `${START}(?:the |my |our )?(?<place>[\\p{L}' -]+?) opens(?: up)? (?:at|from) ${HOUR}\\S*(?: ?[ap]m)? (?:today|tomorrow|now|this morning|instead)\\b`,
    "u",
  ),
  /** A school that closes at noon wants the child fetched then, and that is another rule. */
  CLOSES = new RegExp(
    `${START}(?:(?:they're|they are|they'll be|they) (?:locking|closing|shutting|lock|close|shut)(?: up)? (?<shut>(?:the |our )?[\\p{L}' -]+?)|(?:the |my |our )?(?<place>(?!.*\\b(?:school|nursery|kindergarten|daycare)\\b)[\\p{L}' -]+?) (?:closes|shuts|locks up|is closing|is shutting)(?: up)?(?: early)?) (?:at|from|by) ${HOUR}(?<tells>.*)`,
    "u",
  ),
  /** What lands or gets in, and you with it, at another hour than it was going to. */
  LANDS = new RegExp(
    `${START}(?:my |the |our )?(?:flight|plane|train|ferry|bus|coach)(?:'ll| will| is| now| only|'s)* (?:lands?|landing|gets? (?:me |us )?(?:in|there)|getting in|arrives?|arriving|comes? in|coming in|due in)(?: now| only)* (?:(?:at|by|for|around|about|only|now) )*${HOUR}(?<tells>.*)`,
  ),
  /** "My flight home got delayed and I only land at noon" */
  I_LAND = new RegExp(
    `(?:^|[,;] ?|\\band )(?:i|we)(?:'ll| will)?(?: now| only| actually)* (?:land|touch down|get off the plane|get back|get in) (?:now |only )?(?:at|around|about|by) ${HOUR}`,
  ),
  /** "The roads are closed until noon": nobody gets anywhere before that. */
  NO_ROADS = new RegExp(
    `\\b(?:roads|streets|every road|everything)(?:'re| are| is)?(?: all| still| completely)* (?:closed|shut|blocked|impassable|flooded|iced over|snowed in) (?:until|till) ${HOUR}`,
  ),
  /** "Missed my train, next one gets in 8.50" */
  NEXT_ONE = new RegExp(
    `\\bnext (?:one|train|bus|flight|plane|ferry|coach)(?:'ll| will| only| is)* (?:lands?|gets? (?:me |us )?(?:in|there)|arrives?|comes in|due in)(?: (?:at|by|around|about|only))* ${HOUR}`,
  ),
  /** "Ferry not leaving before 11" */
  RIDE_LEAVES = new RegExp(
    `\\b(?:flight|plane|train|ferry|boat|bus|coach)(?:'s| is| was)?(?: now| still)* (?:not|isn't|won't|won't be|doesn't|can't) (?:be )?(?:leav\\w+|depart\\w*|go(?:ing)?|sail\\w*|tak\\w+ off|run(?:ning)?|board\\w*) (?:before|until|till) ${HOUR}`,
  ),
  /** "Work won't let me go til 6", when no work is on the day */
  KEPT = new RegExp(
    `\\b(?:won't let|not letting|isn't letting|aren't letting|doesn't let|keeping|kept|needs|need) (?:me|us)(?: (?:go|leave|out|off|here|there|in|back|behind|late))*(?: home)? (?:until|till|before) ${HOUR}`,
  ),
  EARLY = /\b(?:early|today|now|only|already)\b/,
  IS_NEWS = /\b(?:now|instead|only|not)\b/;
const EVERYBODY = "(?:(?:i|we|you|everybody|everyone|they all|all of us) )?";
const AFTER = [
  `${START}(?:${ME}${NOT}|(?:nobody|no one) (?:can|may|is allowed to)) (?:stay|be|remain|hang around)${PLACE} (?:after|past|beyond|later than|longer than) ${HOUR}`,
].map((said) => new RegExp(said));
const LEAVES = new RegExp(
    `${START}${EVERYBODY}${ADVERBS}(?:have|has|need|needs|must|got|'ve got|gotta|should)(?: got)?(?: to)? (?<does>leave|be out of|be away from|be gone from|get out of|get away from|vacate|clear out of|be off)${PLACE} (?:by|before|no later than|at) ${HOUR}`,
  ),
  IS_OUT = /^(?:be|get|clear)/;
/** Not a place: "won't be ready until 3". */
const NO_PLACE =
  /^(?:ready|done|finished|fixed|open|available|free|able|over|delivered|allowed|the last|the first|to (?:the |my )?bed|up|asleep|working|happy|paid|sure)\b/;

/** "The boiler man is stuck at another job, won't be here til 4": it is somebody else who won't. */
const IS_THEIRS = /\b(?:he|she|they|he's|she's|they're)\b|^[^,]*\b(?:rang|called|texted|messaged)\b/;

/** What a sentence says about where they can't be. Null: nothing. `low`: in lower case, with plain quotes. */
export function awayIn(low: string): Away | null {
  const own = low.search(/[,;] ?(?=(?:[a-z']+ )?(?:can't|cannot|won't|not|stuck|here|home)\b)/);
  if (own > 0 && IS_THEIRS.test(low.slice(0, own)) && !/^[,;] ?(?:so )?(?:i|we)\b/.test(low.slice(own)))
    return null;
  for (const like of BEFORE) {
    const found = like.exec(low);
    if (!found) continue;
    const place = found.groups!.place!.trim();
    if (NO_PLACE.test(place)) return null;
    if (!/^\s?leav/.test(found.groups!.does ?? "") && !/^out of (?:the (?:house|flat)|bed)/.test(place))
      return { side: "before", place, how: "gone" };
    // Out of work comes last: then it is the work that takes longer.
    return !place || HOUSE.test(place) ? { side: "before", place, how: "leaves" } : null;
  }
  if (AT_EARLIEST.test(low)) return { side: "before", place: "", how: "gone" };
  if (HERE.test(low)) return { side: "before", place: "", how: "here" };
  if (WITH_THEM.test(low)) return { side: "before", place: "home", how: "leaves" };
  const at = AT_PLACE.exec(low)?.groups!.place;
  if (at && !HOUSE.test(at)) return { side: "before", place: at, how: "at", isMaybe: true };
  if (AT_HOME.test(low) && IS_KEPT.test(low)) return { side: "before", place: "home", how: "leaves" };
  for (const like of AFTER) {
    const found = like.exec(low);
    if (found) return { side: "after", place: found.groups!.place!.trim(), how: "gone" };
  }
  const leaves = LEAVES.exec(low)?.groups;
  if (leaves?.place?.trim() && !/^ for\b/.test(leaves.place))
    return {
      ...{ side: "after", place: leaves.place.trim(), how: "gone" },
      ...(IS_OUT.test(leaves.does!) ? {} : { isMaybe: true }),
    };
  if (RIDE_LEAVES.test(low)) return { side: "before", place: "", how: "sails" };
  if (NO_ROADS.test(low)) return { side: "before", place: "home", how: "leaves" };
  const land = I_LAND.exec(low);
  if (land && (IS_NEWS.test(land[0]) || /\b(?:delay\w*|late|cancell?ed)\b/.test(low)))
    return { side: "before", place: "", how: "flies" };
  if (KEPT.test(low)) return { side: "before", place: "", how: "kept" };
  const lands = LANDS.exec(low);
  if (NEXT_ONE.test(low)) return { side: "before", place: "", how: "gone" };
  if (lands && IS_NEWS.test(lands[0])) return { side: "before", place: "", how: "lands" };
  const closes = CLOSES.exec(low),
    // "The post office closes at 4" is so every day.
    closed = closes && (closes.groups!.shut ?? (EARLY.test(closes[0]) ? closes.groups!.place : undefined));
  if (closed) return { side: "after", place: closed.trim(), how: "shut", isMaybe: true };
  const shut = (SHUT.exec(low) ?? OPENS.exec(low))?.groups?.place;
  return shut ? { side: "before", place: shut.trim(), how: "shut", isMaybe: true } : null;
}
/** Whether a sentence is that kind of news. `agreed`: what the day has. */
export function isAwayNews(low: string, agreed: readonly { title: string; of: unknown }[]): boolean {
  const said = awayIn(low);
  if (!said?.isMaybe) return !!said;
  // "The pool" is where they swim.
  const place = kindOf(said.place)?.place;
  return (
    namedIn(said.place, agreed) !== null ||
    (place !== undefined && agreed.some(({ title }) => kindOf(title)?.place === place))
  );
}
/**
 * "The cake shop shuts at 5" is so every day, and it is news when they were going to fetch the cake at six. `planned`: what
 * they said before it, with its hour.
 */
export function shutsBefore(low: string, planned: readonly { title: string; start: Minute }[]): boolean {
  const { place = "" } = CLOSES.exec(low)?.groups ?? {},
    [time] = timesIn(low);
  if (!place || !time) return false;
  const own = wordsIn(place);
  return planned.some(
    ({ title, start }) =>
      byDay(start) > byDay(time.start.minute) &&
      (isDoneThere(place, title) || wordsIn(title).some((word) => own.some((one) => isSame(one, word)))),
  );
}
/** Shops shut in the afternoon, and "6" after that is six in the evening. */
const byDay = (minute: Minute) => (minute < 7 * 60 ? minute + 12 * 60 : minute);

/** "I'll be there around 12", after they said what went wrong. */
export const isArrival = (low: string) => ARRIVES.test(low);
/** The same, when it stands behind what went wrong. */
export const arrivesAfter = (low: string) => low.search(ARRIVES) > 0;

const HOUSE = /^(?:out of )?(?:the |my |our )?(?:house|home|flat|apartment|door|bed)$/,
  CARE = /\b(?:vet|hospital|doctor|clinic|dentist|a&e|emergency room)\b/,
  SMALL = /^(?:(?:in|into|to|at|on|back|the|my|our|over|up|down|inside|near|for|with|from|of|out|a) )*/,
  /** No place in particular, so all of them. */
  ANYWHERE = /^(?:|there|here|in|back|out|over|anywhere|anything|it|that|this|town|on time|today)$/,
  WORK = /^(?:work|office|job|desk|shift|(?:to|in|at)? ?work)$/,
  INTO_WORK = /^(?:back )?in(?:to work| work)?$/;
export const isAway = (thing: Thing) => thing.place !== "online" && thing.where !== HOME;

/** A shop that shuts at its hour, when something was planned there after it. */
export function shutAsAlways({ low, day }: Clause): Away | null {
  const place = CLOSES.exec(low)?.groups!.place?.trim();
  return place &&
    shutsBefore(
      low,
      day.things.filter((t) => t.state === "on"),
    )
    ? { side: "after", place, how: "shut", isMaybe: true }
    : null;
}
/** The sentence and what it does to the day. False when it names a place that nothing of the day is at. */
export function notThere(c: Clause): boolean {
  const said =
    awayIn(c.low) ??
    shutAsAlways(c) ??
    (isArrival(c.low) ? ({ side: "before", place: "", how: "gone" } as const) : null);
  const time = c.times.findLast(({ from }) => !INSTEAD_OF.test(c.low.slice(0, from))) ?? c.times.at(-1);
  if (!said || !time) return false;
  const ahead = c.day.things.filter((t) => t.state === "on" && isAhead(c.day, t)),
    out = ahead.filter(isAway);
  const { you } = c.people,
    now = Math.max(c.day.minute, 0);
  // Work that goes on longer is news about the work, and `notOutBefore` knows what to do with it.
  if (said.how === "leaves" && !said.place && c.jobs().length) return false;
  if (said.how === "leaves") return c.block(you, now, hourIn(c, time, out, "before"), HOME);
  if (said.how === "here") {
    const at = out.filter((t) => t.start <= c.day.minute && t.doer === "you").at(-1);
    const until = hourIn(c, time, out, "before");
    return at ? c.block(you, now, until, at.where) : c.block(you, now, until, null, null);
  }
  if (said.how === "flies") return c.block(you, now, hourIn(c, time, ahead, "before"), null);
  if (said.how === "kept" && c.jobs().length) return false;
  if (said.how === "sails") {
    const ride = c.thing(null, { onlyByName: true }),
      at = ride && c.nearest(time, ride);
    return !!ride && isRide(ride) && c.reschedule(ride, at!, at! + ride.end - ride.start);
  }
  // The ride is on the day itself, and only takes until then.
  const ride = said.how === "lands" ? c.thing(null, { onlyByName: true }) : null;
  if (ride && isRide(ride)) {
    const until = c.nearest(time, { ...ride, start: ride.end });
    return until > ride.start && c.reschedule(ride, ride.start, until);
  }
  // "I won't be home before 7", said of the evening: they are still at home this morning.
  if (said.side === "before" && HOUSE.test(said.place)) {
    const mine = out.filter((t) => t.doer === "you"),
      leaves = Math.min(...mine.map((t) => t.start)),
      back = ahead.filter((t) => t.where === HOME && (leaves === Infinity || t.start > leaves)),
      hour = hourIn(c, time, back, "before");
    return c.block(you, Math.max(now, leaves < hour ? leaves : now), hour, null, HOME);
  }
  const meant = placesIn(said.place, out);
  if (said.how === "at") {
    const until = hourIn(c, time, out, "before");
    // The day has no stop at the vet, but whoever sits there can only do what can be done from anywhere.
    if (!meant) return CARE.test(said.place) && c.block(you, now, until, null, null);
    return (
      meant !== "all" &&
      !c.jobs().some(({ where }) => meant.includes(where)) &&
      c.block(you, now, until, meant[0]!)
    );
  }
  // A call has no place, and an hour that somebody can't do is an hour they can't do.
  if (!meant || (said.how === "shut" && meant === "all")) return false;
  const about = meant === "all" ? out : out.filter((t) => meant.includes(t.where)),
    hour = hourIn(c, time, about, said.side);
  // The nursery opens later, so that is when you bring them: only the nursery ever had a say in that hour.
  if (said.how === "shut" && said.side === "before") {
    const theirs = about.filter((t) => t.start < hour && BRINGS.test(t.title));
    for (const t of theirs) c.reschedule(t, hour, hour + t.end - t.start);
    if (theirs.length) return true;
  }
  const [from, until] = said.side === "before" ? [now, hour] : [hour, MIDNIGHT];
  // A place that is shut is shut for everybody who had to be there.
  const who =
    said.how === "shut"
      ? ["you", ...about.flatMap((t) => [t.doer, ...t.with])].filter((key) => key)
      : [you.key];
  for (const place of meant === "all" ? [null] : meant)
    for (const person of c.people.all.filter(({ key, role }) => role !== "desk" && who.includes(key)))
      c.block(person, from, until, null, place);
  return true;
}
const INSTEAD_OF = /\b(?:instead of|rather than|not)(?: at)? *$/;

/** Every place of the day they may mean, "all" when they mean no place in particular, and null when it is in none of them. */
function placesIn(said: string, out: readonly Thing[]): string[] | "all" | null {
  const bare = said.replace(SMALL, "").trim(),
    // "Team lunch at the office" is no job, and still at the office.
    jobs = out
      .filter(
        ({ place, title }) => place === "work" || (/\boffice\b/.test(bare) && /\boffice\b/i.test(title)),
      )
      .map(({ where }) => where);
  if ((INTO_WORK.test(said) || WORK.test(bare)) && jobs.length) return [...new Set(jobs)];
  if (ANYWHERE.test(bare)) return "all";
  const words = wordsIn(bare);
  const points = out.map((t) => {
    const own = wordsIn(`${t.title} ${t.where}`);
    return words.filter((word) => own.some((one) => isSame(one, word))).length;
  });
  const most = Math.max(0, ...points);
  return most ? [...new Set(out.filter((_, i) => points[i] === most).map(({ where }) => where))] : null;
}
const wordsIn = (said: string) =>
  (said.toLowerCase().match(/[\p{L}\p{N}']{3,}/gu) ?? [])
    .map((word) => word.replace(/'?s$/, ""))
    .filter((word) => !/^(?:the|and|with|for|from)$/.test(word));
const isSame = (a: string, b: string) =>
  a === b || (a.length > 4 && b.length > 4 && (a.startsWith(b) || b.startsWith(a)));

/** "2.30" is the one of the two that is nearer to what they can't be at. */
function hourIn(
  c: Clause,
  { start: { minute, sure } }: Time,
  about: readonly Thing[],
  side: Away["side"],
): Minute {
  const all = (sure || minute >= NOON ? [minute] : [minute, minute + NOON]).filter((at) => at > c.day.minute),
    [first = minute] = all;
  const far = (at: Minute) =>
    Math.min(...about.map((t) => Math.abs((side === "before" ? t.start : t.end) - at)));
  return about.length ? (all.toSorted((a, b) => far(a) - far(b))[0] ?? first) : first;
}
