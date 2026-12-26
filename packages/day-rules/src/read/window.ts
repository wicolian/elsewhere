// "The repairman can only come between 12 and 2, I have to be there." Somebody from outside gives you hours, and you have to be
// where they come to. That is a stop with hours of its own: nobody moves it, puts it off or calls it off. The words around the
// name and the hours are blanked, so everything after this reads "the repairman between 12 and 2". Every letter stays where it was.
import { literal } from "../literal.ts";
import type { Thing } from "../types.ts";
import { HOME } from "../types.ts";
import { upper } from "../words.ts";
import type { Span } from "./text.ts";

export type Visit = Span & {
  /** "The repairman". Null for a delivery, and for somebody they know by name. */
  who: string | null;
  /** They come at some time after that, so nobody has them any sooner. */
  isOpen: boolean;
  /** They come to where you work, and not to your home. */
  atWork: boolean;
  /** Said to be at home. */
  atHome: boolean;
  /** They came up with it now, so nothing on the day has made room for it yet. */
  isNew: boolean;
  /** You go to them: "the camera shop can only see me between 1 and 2". */
  goThere: boolean;
};

const CLOCK = String.raw`(?:(?:half |quarter )(?:past |to )?)?\d{1,2}(?:[:.]\d{2})?(?:\s?[ap]\.?m\b\.?)?(?! ?(?:hours?|hrs?|min|people|of us|%))|noon|midday`,
  SPAN = String.raw`(?:from |between |btw |betw?een )?(?:${CLOCK})\s?(?:to|until|till?|til|and|&|[-–])\s?(?:${CLOCK})`,
  /** One side only. */
  FROM = String.raw`(?:(?:any ?time |some ?time |only |just )*(?:after|from)|not (?:before|until|till?)|no earlier than) (?:${CLOCK})(?!\s?(?:to|until|till?|til|and|&|[-–])\s?\d)(?: (?:on|onwards|or later)(?!\p{L}))?`;
/** Who comes to your door to do something there, and works by hours like that. */
const TRADE = `(?:${[
  "repair ?(?:man|men|guy|person|woman|people|company)",
  "landlord|landlady|engineer|technician|plumber|electrician|locksmith|glazier|roofers?|builders?|handyman|courier|installers?|fitters?|surveyor|exterminator|pest control|chimney sweep|decorators?|movers|tow truck|mechanic|carpenter|joiner|tiler|plasterer",
  "(?:gas|boiler|delivery|internet|broadband|wifi|cable|sofa|fridge|freezer|heating|window|alarm|recovery|breakdown|tow|maintenance|carpet|kitchen|tv|phone|water|oven|dishwasher|washing machine|aircon|ac|lift|removals?|parcel|key|lock|roof|glass|bt) (?:man|men|guys?|person|people|woman|lady|truck|van|company|service|team)",
  "delivery|man|guy|guys",
].join("|")})`;
const WORD = String.raw`(?!(?:between|after|before|around|about|i|we|he|she|they|it|my|our|the|and|but|so|or|to|is|are|was|for|on|in|at|with|by|from|until|till|pick|collect|call|meet|see|let|a|an|new|only|no)\b)[\p{L}'’&-]+`,
  WHO = String.raw`(?<who>(?:(?:the|my|our|a|an) )?(?:${WORD} ){0,2}?${TRADE})`,
  /** Anybody at all, when you say that you have to be there for it. */
  ANYBODY = String.raw`(?<who>(?:(?:the|my|our|a|an) )?${WORD}(?: ${WORD}){0,2}?)`,
  A_PLACE = String.raw`(?<who>(?:the |my |our )?(?:${WORD} ){0,2}?(?:shop|store|garage|bank|clinic|surgery|embassy|consulate|office|tailor|optician|dentist|doctor|gp|vet|physio|hospital|lawyer|solicitor|accountant|notary|landlord|agent|council|hairdresser|barber))`;
/** What people put between who comes and when. Nothing else may stand there, so it is about their coming and about nothing else. */
const FILLER = `(?:(?:${[
  "can|could|will|would|is|are|has|have|had|must|needs?|wants?|might|should|may|be|been|to|get|gets|got|getting",
  "['’]s|['’]ll|['’]re|['’]d|he['’]?s|she['’]?s|they['’]?re|he|she|they|it|that|which",
  "only|now|just|probably|definitely|finally|apparently|also",
  "says?|said|reckons?|promised|told me|told us|texted|rang|called|messaged|emailed|confirmed|quoted|offered|booked|due|scheduled|gave (?:me|us)|given (?:me|us)|got back to (?:me|us)",
  "come|comes|coming|arrives?|arriving|turns? up|turning up|visits?|make it|do it|do|fix it|look at it|get here|get to (?:me|us)|gets? there|drop by|pop (?:in|over|round)",
  "here|there|over|round|around|by|out|today|this morning|this afternoon|for|at|in|on|me|us",
  "with (?:me|us)|mine|ours|my (?:place|house|flat|home)",
  "a|an|the|slot|window|time|any ?time|some ?time|some point|somewhere|between",
].join("|")})(?![\\p{L}]))`;
const GAP = String.raw`(?:[\s,]+|(?:, |\. |\s)(?:and|but|so) )`,
  FILLED = `(?<filled>(?:${GAP}${FILLER}|['’](?:s|ll|re))*?)`;
const SOMEBODY = "(?:i|we|someone|somebody|one of us|you|an adult)",
  MUST = "(?:(?:['’]ve|['’]ll|have|has|had|needs?|must|should|got|gotta|gonna|want|to|will|going) ?)+",
  WHERE = String.raw`(?: (?:at home|home|in|here|there|around|about|present|on site|at the (?:flat|house|door|shop|cafe|café|bakery|restaurant|salon|studio|office|bar|pub|kitchen)))+`;
/** "And I have to be there", "someone has to be in", "I need to let him in". */
const STAY = `(?:${[
  `(?:${SOMEBODY} ?)?${MUST}(?:be|stay|wait)${WHERE}(?: (?:for|to let|to open|to sign|when|while)(?: (?:him|her|them|it|that|in|up|for|they|he|she|come|comes))*)?`,
  `(?:${SOMEBODY} ?)?${MUST}(?:let|open up for|sign for|wait for|wait in for|meet|show) (?:him|her|them|it)(?: (?:in|round|inside|up|there|at the (?:flat|house|door|shop|cafe|bakery)))?`,
  // "And wants me in", "it has to be signed for"
  `(?:(?:he|she|they) )?(?:wants?|needs?) (?:me|us|someone|somebody)(?: to be)?${WHERE}`,
  "(?:(?:it|which|that) )?(?:has to|needs to|must) be signed for",
].join("|")})(?: today)?(?![\\p{L}])`;
const JOIN = String.raw`(?:\s*[.,;]?\s*(?:(?:and|so|but|because|cos|as|since|then|which means) )?)`,
  START = String.raw`(?<=^|[.,;:!?\n]\s*|\b(?:and|but|because|as|since|so|cos) )`;
const WAITING = String.raw`(?:(?:i['’]?m |i |we['’]?re |we |just )?(?:(?:have|has|got|need|needs|must|ve|i['’]ve|to|be|stay|stuck|am) )*(?:waiting(?: in| at home| here)?|wait(?: in)?|home|in|let|letting) (?:for )?)`;
const WINDOW = `(?<hours>${SPAN}|${FROM})`;
const say = (...parts: string[]) => new RegExp(START + parts.join(""), "iu");
const NOT_BEFORE = String.raw`(?:before|until|till?) (?:${CLOCK})`;
type Way = {
  is: RegExp;
  /** Without this in the text there is nothing to look for, and that is found out much sooner. */
  onlyIf: RegExp;
  goThere?: true;
  needs?: "stay";
  /** The hours stand before who comes, or the words have to be turned round for another reason. */
  turned?: (who: string, hours: string) => string;
};
const A_TRADE = new RegExp(TRADE, "iu"),
  STAYS = /\b(?:wants?|needs?|be|stay|wait|let|open|sign(?:ed)?|meet|show)\b/i,
  HAS_HOURS = /\d|noon|midday/i;
const WAYS: readonly Way[] = [
  // "I need to be home between 12 and 2 for the boiler man"
  {
    onlyIf: A_TRADE,
    is: say(
      `(?<stay>${STAY})`,
      GAP,
      WINDOW,
      String.raw`,? (?:for|because|cos|as) (?:of )?`,
      WHO,
      "(?: (?:is |are |['’]s )?(?:coming|comes|visiting|due))?",
    ),
    turned: (who, hours) => `${who} ${hours}`,
  },
  // "They're delivering my sofa between 10 and 2"
  {
    onlyIf: /\b(?:deliver|bring|drop)/i,
    is: say(
      String.raw`(?:they|he|she|\p{L}+)(?:['’]?re|['’]?s| are| is| will be| will|['’]ll be)? (?:deliver(?:ing)?|bring(?:ing)?|drop(?:ping)? off) (?:my|our|the|a) (?:new |big )?`,
      `(?<who>${WORD}(?: ${WORD})?)`,
      GAP,
      WINDOW,
      `(?<stay>${JOIN}${STAY})?`,
    ),
    turned: (who, hours) => `${who} delivery ${hours}`,
  },
  // "The engineer won't come before 2"
  {
    onlyIf: A_TRADE,
    is: say(
      WHO,
      String.raw`(?<filled>(?: says?| said| reckons?| texted| rang|,)*(?: (?:he|she|they|it))? (?:won['’]?t|can['’]?t|cannot|can not|will not|isn['’]?t)(?: (?:be|able|to|come|coming|get|make|it|do|arrive|here|there|round|over|free))*)`,
      GAP,
      `(?<hours>${NOT_BEFORE})`,
      `(?<stay>${JOIN}${STAY})?`,
    ),
  },
  { onlyIf: A_TRADE, is: say(WHO, FILLED, GAP, WINDOW, `(?<stay>${JOIN}${STAY})?`) },
  { onlyIf: A_TRADE, is: say(WHO, FILLED, `(?<stay>${JOIN}${STAY})`, GAP, WINDOW) },
  {
    onlyIf: A_TRADE,
    is: say(
      `(?<stay>${WAITING})`,
      WHO,
      "(?<filled>(?: in| to (?:come|arrive|turn up|be here))?)",
      GAP,
      WINDOW,
    ),
  },
  {
    onlyIf: /\b(?:see|fit|squeeze|take|do|look at|have)\b/i,
    is: say(
      A_PLACE,
      String.raw`(?<filled> (?:can|could|will|['’]ll)(?: only| now| just)* (?:see|fit|squeeze|take|do|look at|have)(?: (?:me|us|it|that|him|her|them|in|a look))*(?: any ?time| some ?time)?)`,
      GAP,
      WINDOW,
      `(?<stay>${JOIN}${STAY})?`,
    ),
    goThere: true,
  },
  { onlyIf: STAYS, is: say(ANYBODY, FILLED, GAP, WINDOW, `(?<stay>${JOIN}${STAY})`), needs: "stay" },
];
const ON_ITS_OWN = /^(?:(?:the|my|our|a|an) )/i,
  /** "The man", after "the dishwasher is leaking". A guy in "lunch with a guy" is somebody else. */
  ONLY_A_MAN = /^(?:a |an )?(?:man|guy|guys)$/i,
  /** Things come, and nobody can write to them. */
  IS_SOMEBODY = /(?<!deliver(?:y|ies)|movers|control|truck|van)$/i;
const AT_THE_SHOP = /\bat the (?:shop|cafe|café|bakery|restaurant|salon|studio|office|bar|pub|kitchen)\b/i;

const AT_HOME = /\b(?:home|house|flat|mine|ours|my place)\b/i;

const blank = (words: string) => words.replace(/[^\n]/g, " ");
/** What they go by: the "boiler man" is who the "boiler service" is about. */
const callsOf = (who: string) => {
  const all = who.toLowerCase().trim().split(/\s+/);
  return all.filter(
    (word, i) => (i === all.length - 1 || word.length > 3) && !/^(?:the|man|guys?|our|repair)$/.test(word),
  );
};

/**
 * Finds everybody who comes in hours of their own. Whoever stands in the day already, or earlier in the text with an hour, only
 * has new hours, and that is news about them and no second visit.
 */
export function visitsIn(
  text: string,
  before: readonly Pick<Thing, "title">[],
): { text: string; visits: Visit[] } {
  let now = text;
  const visits: Visit[] = [];
  if (!HAS_HOURS.test(text)) return { text, visits };
  for (const { is, goThere, needs, turned } of WAYS.filter(({ onlyIf }) => onlyIf.test(text)))
    for (let from = 0, found; (found = is.exec(now.slice(from)));) {
      const at = from + found.index,
        to = at + found[0].length,
        {
          who,
          filled = "",
          hours,
          stay = "",
        } = found.groups as Record<string, string | undefined> as {
          who: string;
          filled?: string;
          hours: string;
          stay?: string;
        };
      from = to;
      if (ONLY_A_MAN.test(who)) continue;
      const calls = callsOf(who),
        called = `(?<!\\p{L})(?:${calls.map(literal).join("|")})s?(?!\\p{L})`,
        saidBefore = new RegExp(`${called}[^.,;\\n]{0,40}\\d|\\d[^.,;\\n]{0,20}${called}`, "iu");
      if (
        (calls.length &&
          (saidBefore.test(now.slice(0, at)) ||
            before.some(({ title }) =>
              title
                .toLowerCase()
                .split(/\s+/)
                .some((word) => calls.includes(word)),
            ))) ||
        visits.some((one) => one.from < to && one.to > at) ||
        (needs === "stay" && !stay)
      )
        continue;
      const name = at + found[0].indexOf(who),
        when = at + found[0].lastIndexOf(hours),
        isOpen =
          new RegExp(`^(?:${FROM}|${NOT_BEFORE})$`, "iu").test(hours) &&
          !new RegExp(`^(?:${SPAN})$`, "iu").test(hours);
      // An open side is read as the hour it begins.
      const kept = isOpen
        ? hours
            .replace(/^\D*?(?=(?:half|quarter|\d|noon|midday))/i, blank)
            .replace(/ (?:on|onwards|or later)$/i, blank)
        : hours;
      const words = turned
        ? turned(who, isOpen ? kept.trim() : hours)
        : blank(now.slice(at, name)) + who + blank(now.slice(name + who.length, when)) + kept;
      now =
        // It is a thought of its own, also after "the fridge died and".
        now
          .slice(0, at)
          .replace(/\b(?:and|but|because|as|since|so|cos) $/i, (join) => `;${blank(join.slice(1))}`) +
        words.padEnd(to - at).slice(0, to - at) +
        now.slice(to).replace(/^ (?=(?:and|but|then) )/i, ";");
      visits.push({
        ...{ from: at, to },
        who:
          needs || goThere || / delivery /.test(words) || !IS_SOMEBODY.test(who)
            ? null
            : upper(who.replace(ON_ITS_OWN, "the ").replace(/^(?!the )/i, "the ")),
        isOpen,
        atWork: AT_THE_SHOP.test(`${stay} ${filled}`),
        atHome: AT_HOME.test(`${stay} ${filled}`),
        goThere: !!goThere,
        isNew: stay !== "" || isOpen || /\bonly\b/i.test(filled),
      });
    }
  return { text: now, visits: visits.sort((a, b) => a.from - b.from) };
}

/** What somebody does who has a shop, a kitchen or a cafe of their own to run. */
const RUNS_IT =
    /^(?:open(?:ing)?(?: up)?$|clos(?:e|ing)(?: up)?$|(?:open(?:ing)?|clos(?:e|ing)) (?:up )?(?:the )?(?:shop|cafe|café|bakery|salon|studio|bar|pub|restaurant|kitchen|store)\b|(?:lunch|dinner|breakfast) (?:service|rush)\b|dough\b|prep\b|stock ?tak)/i,
  /** What only a home has, and what a kitchen that cooks for others has as well. */
  OF_THE_HOME =
    /\b(?:my (?:house|flat|home|kitchen)|at home|boiler|radiator|washing machine|dryer|dishwasher|bath(?:room|tub)?|shower|toilet|loo|telly|tv|locked (?:myself )?out)\b/i;
/** Comes to where you work, and never to your door at home. */
const COMES_TO_WORK =
  /\b(?:(?:health|food|hygiene|safety|fire) (?:inspector|inspection)|supplier|wholesaler|rep)\b(?!.*\bcall)/i;
/** What belongs to running the place: it is there, and today. When it opens and closes is on the door. */
export const atTheShop = (thing: Thing, shop: Pick<Thing, "place" | "where"> | null): Thing => {
  if (!runsIt(thing))
    return COMES_TO_WORK.test(thing.title)
      ? { ...thing, ...shop, firm: [...new Set([...thing.firm, "place"] as const)] }
      : thing;
  const isOnTheDoor = /^(?:open|clos)/i.test(thing.title);
  return {
    ...thing,
    ...shop,
    firm: [
      ...new Set([...thing.firm, ...(isOnTheDoor ? (["time"] as const) : []), "place", "today"] as const),
    ],
  };
};
export const runsIt = ({ title }: Pick<Thing, "title">) => RUNS_IT.test(title);
/** "Wedding cake delivery 12:30", on the day of whoever bakes it: it is theirs to bring, and nobody waits in for it. */
export const isTheirsToBring = ({ title }: Pick<Thing, "title">) =>
  /\b(?:cakes?|bouquets?|flowers|catering|orders?|bread|pastries|sandwiches|lunches|platters?)\b.*\b(?:delivery|drop.?off)$/i.test(
    title,
  );
const FOR_A_PARTY = /\b(?:cakes?|flowers|bouquets?|balloons|catering)\b/i,
  A_PARTY = /\b(?:wedding|party|birthday|ceremony|anniversary|funeral|christening)\b/i;
/** Nobody has the cake on another day than the wedding. */
export const isForToday = ({ title }: Pick<Thing, "title">, others: readonly Pick<Thing, "title">[]) =>
  FOR_A_PARTY.test(title) && (A_PARTY.test(title) || others.some((one) => A_PARTY.test(one.title)));
/** Where they are needed: at work when they said so, or when what broke is there. */
export const isAtWork = ({ atWork, atHome, goThere }: Visit, broke: string): boolean =>
  !goThere && (atWork || (!atHome && !OF_THE_HOME.test(broke)));

/** The visit as a thing of the day. `shop`: where they work, when it is there. */
export function asVisit(
  thing: Thing,
  { goThere, isOpen }: Visit,
  desk: string | null,
  shop: Pick<Thing, "place" | "where"> | null,
): Thing {
  const there = goThere
    ? {}
    : {
        ...(shop ? { place: shop.place, where: shop.where } : { place: "home" as const, where: HOME }),
        light: true,
      };
  return {
    ...thing,
    ...there,
    with: desk && !thing.with.includes(desk) ? [...thing.with, desk] : thing.with,
    // Whoever comes after three may as well come at five. That is a question to them, and no new day.
    firm: [
      ...(isOpen && desk ? [] : (["time"] as const)),
      ...(["place", "today"] as const),
      ...(goThere ? (["who"] as const) : []),
    ],
    sure: true,
  };
}
