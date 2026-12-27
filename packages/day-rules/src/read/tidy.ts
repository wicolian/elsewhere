import { KIND_WORDS } from "../kinds.ts";
import { upper } from "../words.ts";
import { flat, trim } from "./text.ts";
import type { Span } from "./text.ts";

/** What somebody typed, with the shorthand and the slips written out. Everything after this reads careful English. */
export type Tidy = {
  text: string;
  /** Where a stretch of `text` came from, in the words as they were typed. */
  typed(span: Span): Span;
};

/** Short for something, or a slip so common that everybody knows what it means. */
const SHORT_FOR: Record<string, string> = {
  // The apostrophe is the first thing to go on a phone.
  cant: "can't",
  wont: "won't",
  dont: "don't",
  didnt: "didn't",
  doesnt: "doesn't",
  isnt: "isn't",
  arent: "aren't",
  wasnt: "wasn't",
  hasnt: "hasn't",
  havent: "haven't",
  couldnt: "couldn't",
  wouldnt: "wouldn't",
  ive: "I've",
  im: "I'm",
  hes: "he's",
  shes: "she's",
  its: "it's",
  theyre: "they're",
  theyve: "they've",
  weve: "we've",
  youre: "you're",
  theres: "there's",
  thats: "that's",
  lets: "let's",
  oclock: "o'clock",
  // Texting
  w: "with",
  n: "and",
  b4: "before",
  abt: "about",
  pls: "please",
  plz: "please",
  thx: "thanks",
  tmrw: "tomorrow",
  tmr: "tomorrow",
  tmw: "tomorrow",
  tomoz: "tomorrow",
  "2moro": "tomorrow",
  tonite: "tonight",
  "2nite": "tonight",
  untill: "until",
  "'til": "until",
  til: "until",
  wrk: "work",
  wfh: "work from home",
  appt: "appointment",
  appts: "appointments",
  mtg: "meeting",
  mtgs: "meetings",
  bday: "birthday",
  "b-day": "birthday",
  hw: "homework",
  prez: "presentation",
  sesh: "session",
  obv: "obviously",
  dr: "doctor",
  drs: "doctor",
  docs: "doctor",
  doc: "doctor",
  brekkie: "breakfast",
  brekky: "breakfast",
  footy: "football",
  arvo: "afternoon",
  dindins: "dinner",
  telly: "TV",
  hubby: "husband",
  hubs: "husband",
  missus: "wife",
  bf: "boyfriend",
  gf: "girlfriend",
  bestie: "best friend",
  // More than one letter off
  tommorow: "tomorrow",
  tommorrow: "tomorrow",
  tomorow: "tomorrow",
  restaraunt: "restaurant",
  resturant: "restaurant",
  restraunt: "restaurant",
  apointmnt: "appointment",
  diner: "dinner",
  libary: "library",
  dentis: "dentist",
  nersery: "nursery",
};

/** The words a day is made of, worth a second look when one letter is off. */
const WORTH_FIXING = (
  "fever migraine cancelled canceled ankle pick afternoon airport appointment birthday breakfast brunch church coffee collect concert delivery dentist dinner doctor evening flight football grandma groceries " +
  "haircut homework hospital interview lecture library lunch meeting morning nursery optician pharmacy physio plumber practice prescription presentation rehearsal restaurant school seminar " +
  "shopping standup station supermarket swimming theatre therapy tomorrow tonight training tutorial until wedding workshop"
).split(" ");
/** One letter off as well, and still what they meant to write. */
const REAL_WORDS = new Set(
  (
    "never sever lever cancel ankles angle uncle branch bunch launch lurch fight concept concern convert melting mourning practise trailing weeding welding stopping shipping deliver delivers footfall skimming stating " +
    "theater grandpa coffees pack peck pink puck lick kick sick tick lunchtime"
  ).split(" "),
);

/** Two words with one letter missing, too many, wrong, or swapped with its neighbour. */
function isOneSlip(a: string, b: string): boolean {
  let from = 0,
    end = 0;
  while (from < a.length && a[from] === b[from]) from++;
  while (end < Math.min(a.length, b.length) - from && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
  const x = a.slice(from, a.length - end),
    y = b.slice(from, b.length - end);
  return Math.max(x.length, y.length) === 1 || (x.length === 2 && x === `${y[1]}${y[0]}`);
}

function corrected(low: string): string | undefined {
  if (low.length < 4 || REAL_WORDS.has(low)) return undefined;
  // "Meetings" and "cooked" are not slips of the pen.
  if (WORTH_FIXING.some((word) => low.startsWith(word) || low === word)) return undefined;
  return WORTH_FIXING.find((word) => word[0] === low[0] && isOneSlip(low, word));
}

/** One word as they meant it. A capital in the middle of a sentence is a name, and nobody corrects a name. */
function word(typed: string, isFirst: boolean): string {
  const low = flat(typed),
    [stem, own = ""] = low.split(/(?='s$)/) as [string, string?];
  const long = Object.hasOwn(SHORT_FOR, low)
    ? SHORT_FOR[low]!
    : Object.hasOwn(SHORT_FOR, stem) && stem.length > 2
      ? `${SHORT_FOR[stem]!}${own}`
      : undefined;
  // SHOUTING is not a name either.
  if (/^\p{Lu}{4,}$/u.test(typed) && KIND_WORDS.has(low)) return isFirst ? upper(low) : low;
  const isName = /^\p{Lu}/u.test(typed) && !isFirst;
  const meant = long ?? (isName ? undefined : corrected(low));
  if (meant === undefined) return typed;
  return /^\p{Lu}/u.test(typed) ? upper(meant) : meant;
}

type Fix = readonly [pattern: RegExp, put: (m: RegExpExecArray) => string];
const HOUR = "one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve";

const CLOCK_TIME = `(?:half |quarter (?:past|to) )?(?:\\d{1,2}(?:[:.]\\d\\d)?(?: ?[ap]\\.?m)?|noon|midday|${HOUR})`;
/** "Bank 4 sharp" stays at 4. `remarksIn` reads what this leaves. In "9 sharp stand-up" it would be about the thing before. */
const stays = ({ input, index, 0: said }: RegExpExecArray | RegExpMatchArray) =>
  /^\s*(?:$|[,.;:!?\n]|(?:and|then|but|so)\b)/i.test(input!.slice(index! + said.length))
    ? " (set in stone)"
    : "";

/** Said while thinking about the next word. */
const FILLERS =
  /(?<![\d.!?\n,] ?)\bactually\b,?\s*|\bactually(?=\s*(?:[,.!?\n]|$))|\b(?:um+|uh+|erm+|er|hmm+|lol|haha+|you know|i mean|basically|literally|obviously|oh yeah|oh yes)\b,?\s*|\blike,\s*|(?<=\b(?:then|so|and|at|is|for|by) )like\s+/gi;
const FIXES: readonly Fix[] = [
  // "Ill be late" is no illness.
  [
    /\bill (?=(?:be|get|make|have|need|come|arrive|only|not|never|probably|miss|start|leave)\b)/gi,
    () => "I'll ",
  ],
  // "My husband Olu picks up Kit": Olu does.
  [
    /\b(?:my|our) (?:husband|wife|partner|boyfriend|girlfriend|brother|sister) (?=\p{Lu}\p{Ll}+ (?:picks?|takes?|brings?|drives?|collects?|fetches|gets?|drops?|cooks?|does|is|has|will|can)\b)/gu,
    () => "",
  ],
  // The dot in "Dr. Shah" ends no sentence.
  [/\b(dr|mr|mrs|ms|prof|st)\.(?= ?\p{Lu})/giu, (m) => m[1]!],
  [/\bw\/\s*/gi, () => "with "],
  [
    /(?<![\p{L}\p{N}])['’]?[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu,
    (m) => word(m[0], /(?:^|[.!?:\n•*-]\s*)$/.test(m.input.slice(0, m.index))),
  ],
  // "Then Countdown lol, supper 6" keeps its comma.
  [FILLERS, (m) => (/,\s*$/.test(m[0]) && /[\p{L}\p{N}]\s*$/u.test(m.input.slice(0, m.index)) ? ", " : "")],
  [/ & | \+ /g, () => " and "],
  [/@\s*/g, () => "at "],
  // "3ish", "one ish", "half 4 ish", "3 or so"
  [new RegExp(`\\b(${CLOCK_TIME})(?:[ -]?ish\\b| or so\\b)`, "gi"), (m) => `around ${m[1]}`],
  [/\b(?:around|about) around\b/gi, () => "around"],
  // "3 home visits 9:30, 11 and 1": the 3 says how many, and is no hour
  [
    new RegExp(
      `(?<=^|[,.;:!?\\n]\\s*)(?:[2-5]|two|three|four|five) (?=(?:\\p{L}+ )?\\p{L}{3,}s:? (?:at )?${CLOCK_TIME}(?:, ?| ?(?:and|&) ?)(?:at )?${CLOCK_TIME})`,
      "giu",
    ),
    () => "",
  ],
  // How often it is says nothing about today: "injection at 6 every evening", "normally lunch at 1"
  [
    new RegExp(
      `(?<=${CLOCK_TIME}(?:,? (?:sharp|on the dot))?) (?:every|each) (?:single )?(?:day|morning|afternoon|evening|night|week|weekday)\\b`,
      "gi",
    ),
    () => "",
  ],
  [/(?<=(?:^|[,.;:\n])\s*(?:and |then |but )?)(?:normally|usually|typically) (?=\p{L}|\d)/giu, () => ""],
  // "3 sharp", "3 on the dot" and "at 3 prompt" are three o'clock, and nobody moves it
  [
    new RegExp(
      `\\b(${CLOCK_TIME})(?:,? (?:sharp|promptly|prompt|precisely|exactly|on the (?:dot|button|nose))\\b)(?! \\p{L}+s\\b)`,
      "giu",
    ),
    (m) =>
      /(?:\b(?:at|by|from|to|until|for|before|after|around|and|or)|[-–:@/]) ?$/i.test(
        m.input.slice(0, m.index),
      )
        ? `${m[1]}${stays(m)}`
        : `at ${m[1]}${stays(m)}`,
  ],
  [new RegExp(`\\b(?:on the (?:dot|stroke) of|bang on|dead on) (?=${CLOCK_TIME})`, "gi"), () => "at "],
  [/\bat at\b/gi, () => "at"],
  // "Reception 3 to late"
  [/(?<=\d ?(?:[ap]m)? ?)(?:to|til|till|-|–) ?(?:late|close)\b/gi, () => " until late"],
  // "1:1 Kofi"
  [
    /\b(1[:-]1|one to one) (?!(?:with|w|on|at|from|in|for|and|then|call|meeting|chat|prep|notes|catch)\b)(?=\p{L})/giu,
    (m) => `${m[1]} with `,
  ],
  [/\bwalk[ -]through\b(?! (?:the|a|my|our)\b)/gi, () => "walkthrough"],
  // "Cover his late", "on a night"
  [
    /\b((?:cover|covering|do|doing|work|working|swap|swapped|on) (?:a|the|his|her|their|my|\p{L}+'s) )(late|early|night)(?=\s*(?:[,.!?;\n]|$)| (?:so|and|for|today|tonight|now|instead)\b)/giu,
    (m) => `${m[1]}${m[2]} shift`,
  ],
  // "A 3,000 word contract"
  [/(?<![\d.:,])([1-9]\d{0,2}),(?=\d{3}(?![\d.:,]))/g, (m) => m[1]!],
  [/\b(\d{1,2}) o clock\b/gi, (m) => `${m[1]} o'clock`],
  // "3p", "0900 hrs", "17h"
  [/\b(\d{1,2}(?:[:.]\d\d)?)([ap])(?=[\s,.;]|$)/gi, (m) => `${m[1]}${m[2]}m`],
  [/\b([01]\d|2[0-3])([0-5]\d) ?(?:hrs?|hours|h)\b/gi, (m) => `${m[1]}:${m[2]}`],
  [/\b(1[3-9]|2[0-3]) ?h\b(?!\d)/gi, (m) => `${m[1]}:00`],
  // "At 10 30"
  [
    /(?<=\b(?:at|by|for|from|until|till|around|about) )(\d{1,2}) ([0-5][05])\b(?! ?(?:min|people|guests))/gi,
    (m) => `${m[1]}:${m[2]}`,
  ],
];

/** "Meeting at 10 is going to be two hours" is how long they plan it for. Said about a day we know, it is news. */
const PLANNED_FOR: Fix = [
  /(?<=\d ?(?:[ap]m)?),? (?:(?:and )?(?:it|that) |is |it's )?(?:going to|gonna|will|should) (?:be|take|last)(?: about| around)?(?= (?:\d+(?:\.\d)?|an?|half an|one|two|three|four|five)(?: and a half)?[ -]?(?:hours?|hrs?|minutes?|mins?)\b(?! (?:late|later|early|earlier|behind)))/gi,
  () => " for",
];

/** "2 shift at the cafe until 6" is a shift from 2 to 6. "2 kids until 3" and "11 is blocked until 1" are not. */
const FROM_UNTIL: Fix = [
  new RegExp(
    `(?<=^\\s*|[,.;\\n]\\s*)(\\d{1,2}(?:[:.]\\d\\d)? ?(?:am|pm|o'clock)?) (?!(?:kids?|children|people|friends?|guests?|more|of|hours?|hrs?|h|minutes?|mins?|things?|meetings?|calls?|to|til|till|until|am|pm)\\b)((?:(?!\\b(?:is|are|was|be|has|have|can|can't|cannot|won't|not|no|off|closed|blocked|busy|stuck|late|delayed|then|and|open|from|to|at)\\b)[^\\d,.;\\n]){3,40}?|(?:\\p{L}+ )*?at (?:the |my |our )?[\\p{L}'’]+(?: [\\p{L}'’]+)?) (?:until|till|til) (\\d{1,2}(?:[:.]\\d\\d)? ?(?:am|pm)?)(?=\\s*(?:[,.;\\n]|$))`,
    "giu",
  ),
  (m) => `${m[1]} to ${m[3]} ${m[2]}`,
];

export function tidy(source: string, isFirst = false): Tidy {
  // One entry a letter: where in the source it came from.
  let text = source,
    from = Array.from({ length: source.length + 1 }, (_, i) => i);
  if (/\p{Lu}{3}/u.test(text) && !/\p{Ll}/u.test(text)) text = flat(text);
  for (const [pattern, put] of isFirst ? [...FIXES, PLANNED_FOR, FROM_UNTIL] : FIXES) {
    let done = "",
      places: number[] = [],
      last = 0;
    for (const m of text.matchAll(pattern)) {
      const now = put(m),
        end = m.index + m[0].length;
      if (now === m[0]) continue;
      done += text.slice(last, m.index) + now;
      places = places.concat(
        from.slice(last, m.index),
        Array.from(now, (_, i) => from[Math.min(m.index + i, end - 1)]!),
      );
      last = end;
    }
    text = done + text.slice(last);
    from = places.concat(from.slice(last));
  }
  return { text, typed: ({ from: start, to }) => trim(source, { from: from[start]!, to: from[to]! }) };
}
