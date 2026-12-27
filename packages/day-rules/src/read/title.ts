import { kindOf } from "../kinds.ts";
import { literal } from "../literal.ts";
import type { Person } from "../types.ts";
import { isAction, upper } from "../words.ts";
import { FETCH, isNoName } from "./people.ts";
import type { People } from "./people.ts";
import { flat } from "./text.ts";

const wordsOf = (...lists: string[]) => lists.flatMap((list) => list.split(", "));

/** Talk that only leads up to a thing: "so today I've got to", "then I need to". Peeled off one after another. */
const LEADS = wordsOf(
  "so, and, but, then, also, plus, actually, just, maybe, next, later, finally, afterwards, after that, straight after that, right after that, in between, before that, before this, before then, somewhere in there, in there somewhere, somewhere, at some point, some time, again, quickly, hopefully, sometime, really, still, ok, okay, well, right, please",
  "today, tomorrow, tonight, this morning, this afternoon, this evening, in the morning, in the afternoon, in the evening, during the morning, during the afternoon, during the evening, in the, first up, first i, first of all, nothing until, nothing till, nothing before",
  "i said i'd, i said i would, i said i'll, i told him i'd, i told her i'd, i told them i'd, i promised to, i agreed to, i offered to",
  "i'm, i am, i was, i've, i'll, i'd, i, we're, we are, we've, we'll, we, he, she, they, there's, there is, there are, it's, it is, that's, let's",
  "got, gotta, have, had, has, need, needs, want, wants, going, gonna, wanna, will, should, must, to, be, been, get to, get ready for, go, do, doing, is, are, was, were, supposed to, meant to, due to, due, have to, planning to, planning, hoping to, trying to, try to, remember to, don't forget to, don't forget, booked in for, booked in at, booked in, booked, off to, heading to, head to, start, starting",
  "me, a, an, the, at, in, on, of, some, my, our, see, see the, another, coming, with, for",
);
const TRAILS = wordsOf(
  "today, tomorrow, tonight, this morning, this afternoon, this evening, in the morning, in the afternoon, in the evening, near, near there, there, coming, again, please, too, as well, or so, sharp, actually, sometime, some time, anytime, any time, across town, first thing, ideally, hopefully, me, late",
  "at, on, in, from, for, by, around, about, between, and, then, with, is, are, was, start, starts, i, so, because, before that, after that, before, after, afterwards, until, till, the, a, to, my, our",
);
const longestFirst = (all: string[]) =>
  [...all]
    .sort((a, b) => b.length - a.length)
    .map(literal)
    .join("|");
const LEADING = new RegExp(`^(?:${longestFirst(LEADS)})(?![a-z'])[\\s,:.\\-]*`, "i");
const TRAILING = new RegExp(`(?<!\\bcheck)[\\s,:.\\-(]+(?:${longestFirst(TRAILS)})$`, "i");

/** What people say, and what they would write in a calendar. */
const SAID_AS: readonly (readonly [RegExp, string])[] = [
  [
    /^(?:.*\b)?promised (.+?) (?:that )?i(?:'d| would|'ll) (?:pop|come|go|drop|swing|nip) (?:over|round|by|in).*$/i,
    "visit $1",
  ],
  [
    /\b(?:pop|nip|swing|drop|stop|go|head)(?:ping|ping|ging|ing)? (?:over|round|by|in)(?: to| on| and)?(?: see| visit)? (?=(?:my |our )?\p{L})(?!the\b)/iu,
    "visit ",
  ],
  [/\b(?:pop|nip)(?:ping)? (?:over |out |down |in )?(?:to|into) /i, ""],
  [/^(?:to )?leave (?:to|and) /i, ""],
  [/^((?:my |our )?[\p{L}'-]+)(?:'s| is)? (?:calling|ringing|phoning)(?: me)?$/iu, "call with $1"],
  [/^(?:be |get )?(?:back )?(?:at )?home for (?:a |an |the |my )?(\p{L}.*)$/iu, "$1 at home"],
  [/^(?:be |get )?(?:back )?(?:at )?home to (?=\p{L})/iu, ""],
  [/^back (?:to|at|in|on) (?=(?:the |my )?(?:work|shift|duty|school|office|desk))/i, ""],
  // "Get nails done"
  [/^(?:get )?(?:my )?(hair|nails|lashes|brows) (?:done|cut|coloured|colored)$/i, "$1"],
  [/^(?:(?:be )?at )?(?:my |the )?desk$/i, "desk work"],
  [/^(?:be )?(?:back |at )?home$/i, "arriving home"],
  [/^(?:(?:be )?in |go to |go |off to )?bed$/i, "bedtime"],
  [
    /^(?:put )?(?:the |my )?(kids?|children|baby|twins|little one|\p{Lu}[\p{L}]+)(?:'s)? (?:(?:in|to) )?bed$/iu,
    "bedtime for the $1",
  ],
  // "Boss has just dropped a meeting on me"
  [
    /^.*\b(?:dropped|put|added|scheduled|sprung|slotted) (?:in )?(?:a|an|another) (.+?)(?: (?:on|for|in) (?:me|us|my (?:calendar|diary)))?$/i,
    "$1",
  ],
  // "The sitter has Mila", "Grandma has the kids"
  [
    /^((?:the |my |our )?(?:(?:baby)?sitter|nanny|childminder|au pair|mum|mom|dad|grandma|granny|nan|gran|grandpa|grandad|husband|wife|partner|sister|brother|aunt|uncle|neighbou?r))(?:'s got| has got| has| have| is having) ((?:the |my |our )?(?:kids?|children|baby|twins|boys|girls|son|daughter|little one)|\p{Lu}[\p{L}-]+)$/iu,
    "$1 looks after $2",
  ],
  // "Emma needs collecting"
  [/^(.+?) needs? (?:to be )?(?:picking up|picked up|collecting|collected|fetching|fetched)$/i, "pick up $1"],
  // Getting a haircut is a haircut. Getting Sam is not Sam.
  [/^get (?=(?:a |an |my |some )?(?:hair|nails|jab|massage|check))/i, ""],
  [/^with (?:a |an |my )(?=\p{L}+$)/iu, ""],
  [/^(?:to )?(?:leave|set off|head off|heading off)(?= (?:for|to)\b|$)/i, "leaving"],
  [/^(?:start|starting|begin) (?=work|my shift|the shift)/i, ""],
  // "Plumber ONLY between 11 and 2"
  [/(?<=\p{L}) only$/iu, ""],
  // "A 10 o'clock with my manager"
  [/^(?:(?:i've |i |have |had |got )*(?:a |an )?)?with (?=\p{L})/iu, "meeting with "],
];

/** "Son's football" is your son's, and "take kids to school" is about the ones they have. */
const RELATED =
  "(?:(?:grand|step)?(?:son|daughter)|husband|wife|partner|boyfriend|girlfriend|sister|brother|niece|nephew|flatmate|roommate|boss|manager|neighbou?r)";
const YOURS = new RegExp(`(^|\\b(?:with|for|to|from|visit|call|meet) )(${RELATED})(?='s \\p{L}|$)`, "giu");
const THE_ONES =
  /^((?:pick up|take|drop|drop off|bring|collect|get|walk|feed) )(?=(?:kids?|children|baby|twins|boys|girls|dog|cat|car)\b(?!'))/i;
const withOwner = (title: string) =>
  title
    .replace(YOURS, (_, before: string, who: string) => `${before}your ${who.toLowerCase()}`)
    .replace(THE_ONES, "$1the ");
/** Short for longer words, so they are written in capitals. */
const WRITTEN: readonly (readonly [RegExp, string])[] = [
  "GP",
  "TV",
  "MOT",
  "MRI",
  "PTA",
  "PE",
  "U3A",
  "HR",
  "ATM",
].map((word) => [new RegExp(`\\b${word}\\b`, "gi"), word] as const);

/** "Suit from the dry cleaners", "Leo from school": somebody has to go and get it. */
const TO_FETCH =
  /^(?=(?:the |my )?[\p{L}' ]+ from (?:the |my )?(?:\p{L}+ )?(?:school|nursery|daycare|club|station|airport|dry cleaners?|cleaners|estate agent|post office|shops?|pharmacy|chemist|bakery|garage|kennels?)$)(?!(?:pick|get|collect|fetch|bring|take|drop|train|bus|flight|drive|walk|lift|call|work)\b)/iu;

const RELATION =
  /\b(?:my|our) (?=(?:mum|mom|mummy|mommy|dad|daddy|grandma|granny|gran|nan|nana|grandpa|grandad|granddad|amma|appa)\b)/gi;
const BASE: Record<string, string> = {
  picks: "pick",
  picking: "pick",
  takes: "take",
  taking: "take",
  drops: "drop",
  dropping: "drop",
  collects: "collect",
  collecting: "collect",
  fetches: "fetch",
  fetching: "fetch",
  gets: "get",
  getting: "get",
  brings: "bring",
  bringing: "bring",
  walks: "walk",
  walking: "walk",
  "looks after": "look after",
  "looking after": "look after",
  babysits: "babysit",
  babysitting: "babysit",
};
/** What you are doing is a thing to do: "picking up my niece", "cooking dinner". A swimming lesson is not. */
const DOING: Record<string, string> = {
  ...BASE,
  cooking: "cook",
  making: "make",
  visiting: "visit",
  meeting: "meet",
  interviewing: "interview",
  feeding: "feed",
  returning: "return",
  buying: "buy",
  finishing: "finish",
  writing: "write",
  helping: "help",
  tidying: "tidy",
  cleaning: "clean",
};
const IS_DOING = new RegExp(
  `^(${Object.keys(DOING)
    .filter((w) => /ing\b/.test(w))
    .join("|")}) (?!with|at|in|on|for|and|lesson|class|practice|party|prep|notes|room|agenda)(?=\\S)`,
  "i",
);
/** Nobody is at "the teach". As a noun it reads well in every sentence. A swim, a run and a walk do so already. */
const AS_NOUN: Record<string, string> = {
  teach: "teaching",
  coach: "coaching",
  present: "presentation",
  perform: "performance",
  rehearse: "rehearsal",
  write: "writing",
  read: "reading",
  edit: "editing",
  code: "coding",
  record: "recording",
  paint: "painting",
  draw: "drawing",
  sew: "sewing",
  knit: "knitting",
  sing: "singing",
  climb: "climbing",
  cycle: "cycling",
  ski: "skiing",
  stretch: "stretching",
  exercise: "workout",
  meditate: "meditation",
  garden: "gardening",
  iron: "ironing",
  vote: "voting",
  volunteer: "volunteering",
  grade: "grading",
  tutor: "tutoring",
};
const BARE_VERB = new RegExp(`^(${Object.keys(AS_NOUN).join("|")})(?=$| (?:at|with|in|on)\\b)`, "i");
/** "Train at 6" is on rails. "Train with Kim" is not. */
const TRAIN_WITH = /^train (?=with|at the (?:gym|track|pool))/i;
const SOMEBODY_DOES = new RegExp(
  `^(?<who>(?:my |our |the )?[a-zà-ÿ][a-zà-ÿ'-]*)(?:'s| is| will| can)? (?<verb>${Object.keys(BASE).join("|")}|pick|take|drop|collect|fetch|get|bring|walk|look after|babysit)(?<rest> .+)$`,
  "i",
);
/** "Ella has a birthday party" is Ella's birthday party. */
const HAS =
  /^(?<who>(?:my |our |the )?[\p{L}-]+)(?: has| have|'s| has got|'s got) (?:got )?(?:a |an |the |his |her |their )(?<what>\S.*)$/iu;
/** "Mum is coming for dinner" is dinner with Mum, at home. */
const COMING =
  /^(?<who>(?:my |our )?[\p{L}'-]+)(?: is|'s| are|'re| can)? (?:coming|comes|come|visiting|joining|here)(?: over| round)?(?: for (?<what>.+))?$/iu;
/** "The plumber comes at 2", "photographer arrives 10.30", "Engineer can only come 1-3": a visit goes by the name of who comes. */
const ARRIVES =
  /^(?!(?:home|site|school|hospital) visits)(?<who>(?:(?!\b(?:i|we|you|they|he|she|it)\b)[\p{L}'-]+ ){0,3}?[\p{L}'-]+?)(?:'s| is| are| can| should| will)?(?: only| probably)? (?:be here|here|coming|comes|come|arrives?|arriving|turns up|due|visits)(?: over| round| here)?(?: only)?$/iu;
const TO_PLACE =
  /^(?<who>.+?) to (?:the )?(?<place>school|nursery|daycare|kindergarten|preschool|swimming|football|ballet|dance|training|practice)\b/i;
/** "Noah judo" is Noah's judo. */
const OWN_THING =
  /^(?<who>\p{L}+) (?<what>ballet|swimming|football|soccer|gymnastics|judo|karate|dance|piano|violin|guitar|homework|nap|bath|bedtime|dentist|doctor|haircut|party|birthday|training|practice)\b/iu;

/** "Dentist (Leo)" is with Leo. "Physio (knee)" is only the physio. */
const IN_BRACKETS = /\s*\(([\p{L}'-]+)\)/gu;
/** The rest of the sentence says something about the thing: "gas engineer, which is annoying", "meeting with Raj that I can't miss". */
const ASIDE =
  /\s*[,(]?\s*\b(?:which|that|who|whom|because|since|if|when|while|although|though|unless|except)\b.*$/i;

/** Words of a sentence. Nobody writes these in a calendar: "Woke up", "Boss wants me", "It's at the repair shop". */
const TELLING = new Set(
  wordsOf(
    "i, i'm, i've, i'll, i'd, he, she, it, it's, they, we, us, me, you, he's, she's, they're, we're, they've, we've, he'll, she'll, they'll, we'll, swapped, kept, sent, there, there's, this, that, that's, these, those, which, who, what, why, how, when, where",
    "is, are, was, were, am, be, been, being, has, have, had, having, will, would, could, should, can, may, might, must, did, does, isn't, aren't, wasn't, can't, won't, don't, didn't, doesn't, hasn't, haven't, couldn't, wouldn't",
    "said, says, say, told, tells, asked, asks, wants, want, needs, need, called, rang, rung, texted, promised, thinks, think, hope, hopes, know, knows, guess, feel, feels, feeling, seems, looks, sounds, means, went, goes, going, came, comes, gone, got, gets, took, taken, gave, made, makes, left, stayed, started, finished, ended, happened, decided, forgot, forgotten, lost, broke, broken, died, missed, woke, overslept, stuck, changed, moved, cancelled, canceled, closed, booked, trying",
    "every, each, not, never, no, already, yet, still, only, instead, anyway, somehow, probably, maybe, really, very, too, else, ages, otherwise, because, so, but, if, until, till, than",
  ),
);
/** "Pick it up at 5", "Do the pitch": these are fine where they stand. */
const OBJECT = /^(\p{L}+) (?:it|them|him|her|this|that)\b/iu;
/** "Get there by 5:30": there is no thing in it, only that they have to be somewhere. */
const ONLY_GETTING = /^(?:get|getting|arrive|arriving|make it)$/i;
const MOST_WORDS = 5,
  TITLE_CHARS = 60;

/** Would a person write this in a calendar? */
export function isTitle(title: string): boolean {
  const said = isAction(title) ? title.replace(OBJECT, "$1") : title;
  const words = said.match(/[\p{L}\p{N}'’&:.-]+/gu) ?? [];
  if (!words.length || !/\p{L}/u.test(title) || ONLY_GETTING.test(title)) return false;
  // "Lunch with Will" and "a call with IT" are about somebody.
  const isName = (i: number) => i > 0 && (/^\p{Lu}/u.test(words[i]!) || /^with$/i.test(words[i - 1]!));
  if (words.some((word, i) => TELLING.has(flat(word)) && !isName(i) && !(i === 0 && isAction(title))))
    return false;
  if (kindOf(title) !== null || isAction(title)) return true;
  // Nobody knows what it is, so at least it has to be short.
  return said.split(/ (?:with|at|in|on|for|to|of|from|by|and|near) /)[0]!.split(/\s+/).length <= MOST_WORDS;
}

const DOES_THE_RUN =
  /^(?<who>(?:my |our )?[\p{L}'-]+?)(?:'s| is)? (?:does|do|doing|has|handles|handling|covers|covering) (?:the |our |my )?(?<what>(?:school|nursery|daycare|kindergarten) (?:run|pick[ -]?up|drop[ -]?off))\b/iu;
export type Named = { title: string; doer: Person };

const AT_THE_OFFICE = / (?:at|in) (?:the |my |our )?(?:office|work)$/i;
/** What the words are about, as it would stand in a calendar, and who does it. Null when it is not such a thing. */
export const titleOf = (said: string, people: People): Named | null =>
  named(said, people) ?? (ASIDE.test(said) ? named(said.replace(ASIDE, ""), people) : null);

function named(said: string, people: People): Named | null {
  let rest = said
    .replace(/\((?:me|for me)\)/gi, " ")
    .replace(IN_BRACKETS, (_, one: string) => (people.find(one) ? ` with ${one}` : " "))
    .replace(/\s+/g, " ")
    .trim();
  const strip = () => {
    for (let was = ""; was !== rest;) {
      was = rest;
      rest = rest
        .replace(/^[\s,:.\-)*]+/, "")
        .replace(LEADING, "")
        .replace(TRAILING, "")
        .replace(/[\s,:\-.(]+$/, "");
    }
  };
  const rephrase = () => {
    for (const [pattern, as] of SAID_AS) rest = rest.replace(pattern, as);
  };
  let doer = people.you;
  rest = rest
    .replace(/^[\s,:.\-]*(?:(?:and|then|so|but|plus|also|today|tomorrow)\s+)*/i, "")
    .replace(/[\s,:.\-(]+$/, "");
  if (kindOf(rest.replace(ASIDE, "")) !== null || isAction(rest)) rest = rest.replace(ASIDE, "");
  rephrase();

  const coming = COMING.exec(rest.replace(TRAILING, ""));
  const guest = coming && !kindOf(coming.groups!.who!) ? people.find(coming.groups!.who!) : null;
  const has = HAS.exec(rest),
    whose = has && !kindOf(has.groups!.who!) ? people.find(has.groups!.who!) : null;
  if (whose && whose.role !== "you") rest = `${ownerOf(whose.name)} ${has!.groups!.what}`;
  const does = SOMEBODY_DOES.exec(rest),
    who = does && people.find(does.groups!.who!);
  // "My husband does the school run": it is a thing of the day, and it is his.
  const run = DOES_THE_RUN.exec(rest),
    runs = run && people.find(run.groups!.who!);
  if (runs && runs.role === "adult") {
    doer = runs;
    rest = run!.groups!.what!;
  } else if (guest && guest.role !== "you" && guest.role !== "desk")
    rest = coming!.groups!.what
      ? `${coming!.groups!.what} with ${guest.name} at home`
      : `${guest.name}'s visit`;
  else if (does && who && who.role !== "child") {
    doer = who;
    const verb = does.groups!.verb!.toLowerCase();
    rest = `${BASE[verb] ?? verb}${does.groups!.rest}`;
  } else {
    strip();
    rephrase();
    rest = ARRIVES.exec(rest)?.groups!.who ?? rest;
    const lift = TO_PLACE.exec(rest);
    if (
      lift &&
      !new RegExp(`^(?:${FETCH}|going|go)\\b`, "i").test(rest) &&
      people.find(lift.groups!.who!, { child: true })?.role === "child"
    )
      rest = after("take", rest);
  }
  strip();
  // "Dinner's at 8", but not "dinner at Mum's"
  if (/^\S+'s$/.test(rest) && kindOf(rest.slice(0, -2))) rest = rest.slice(0, -2);
  if (doer.role === "you" && !isAction(rest)) rest = TO_FETCH.test(rest) ? after("pick up", rest) : rest;
  rest = rest.replace(IS_DOING, (verb) => `${DOING[verb.trim().toLowerCase()]!} `);
  if (!isAction(rest))
    rest = rest.replace(BARE_VERB, (verb) => AS_NOUN[verb.toLowerCase()]!).replace(TRAIN_WITH, "training ");
  const own = OWN_THING.exec(rest);
  if (own && !kindOf(own.groups!.who!) && people.find(own.groups!.who!))
    rest = rest.replace(own.groups!.who!, ownerOf(own.groups!.who!));
  rest = withNames(
    rest
      .replace(RELATION, "")
      .replace(/\bmy\b/gi, "your")
      .replace(/\bmyself\b/gi, "yourself"),
    people,
  );
  rest = withOwner(rest);
  for (const [pattern, as] of WRITTEN) rest = rest.replace(pattern, as);
  // A meeting is at the office. Who says so for this one does not call it that.
  const bare = rest.replace(AT_THE_OFFICE, "");
  if (bare !== rest && kindOf(bare)?.place === "work") rest = bare;
  return isTitle(rest) ? { title: upper(short(rest)), doer } : null;
}

/** "Noah's judo", "the kids' swimming" */
const ownerOf = (who: string) =>
  `${upper(who)}${/^(?:the )?(?:kids|twins|boys|girls|grandkids|parents)$/i.test(who) ? "'" : "'s"}`;

/** "Kids from school" becomes "pick up kids from school", and "Sam" stays Sam. */
const after = (verb: string, rest: string) =>
  `${verb} ${isNoName(rest.split(/\s/)[0]!) ? rest.charAt(0).toLowerCase() + rest.slice(1) : rest}`;

/** "lunch with sam" is lunch with Sam. */
function withNames(title: string, people: People): string {
  let now = title;
  for (const p of people.all) {
    const name = p.name.replace(/^(?:The|Your) /, "");
    if (name !== p.name || p.role === "you") continue;
    now = now.replace(
      new RegExp(`(?<![\\p{L}\\p{N}])${literal(name)}(?=s?(?![\\p{L}\\p{N}]))`, "giu"),
      () => name,
    );
  }
  return now;
}

/** Not longer than a calendar shows, and never cut in the middle of a word. */
function short(title: string): string {
  if (title.length <= TITLE_CHARS) return title;
  return title.slice(0, title.lastIndexOf(" ", TITLE_CHARS)).trim() || title.slice(0, TITLE_CHARS);
}
