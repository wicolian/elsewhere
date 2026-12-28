import { flat } from "./text.ts";
import type { Piece } from "./pieces.ts";
import type { Time } from "./times.ts";

// "My shift starts at 11 now." They told us about the shift before, so this is no second one. It is news about the first.

const LEAD =
  "(?:(?:and|but|so|oh|ah|actually|wait|no|nope|sorry|also|hang on|correction|turns out|just heard|looks like) )*";
const IS =
  "(?:'s| is| are|'re| will be|'ll be| has been| got| starts?| begins?| (?:only|now) starts?| (?:only|now) begins?| (?:has|is|was) (?:been |got )?(?:changed|moved)(?: to)?)";
/** "The flight now leaves at 16:40", "the vet can see us at 5" */
const COMES =
  "(?:'s| is| are)?(?: (?:now|only))*(?: (?:leaves?|leaving|departs?|departing|takes? off|comes?|coming|arrives?|arriving|opens?|opening))";
const OFFERS =
  "(?: can| could| will|'ll)(?: (?:now|only|still))* (?:do|make|come|manage|(?:squeeze|fit|slot|see|take|have|do) (?:me|us|her|him|them))(?: in)?";
const NOW = "(?: (?:now|instead|after all|actually|already|only|just|really|on|again|at|from))";
/** "Actually gym at 7", "No, dentist at 11" */
const CORRECTS = /\b(?:actually|wait|no|nope|sorry|oops|correction|hang on)[\s,.!:-]*$/;
/** What is said of it when its time is taken out: "my shift starts now", "class is", "dinner now". */
const NEW_TIME = new RegExp(
  `^${LEAD}(?:(?:my|our|the|this|his|her) )?(?<what>.+?)(?:(?:${IS}|${COMES}|(?<offers>${OFFERS}))(?:${NOW}| today| tonight| tomorrow)*|${NOW.replace("|on|again|at|from", "")}(?: today| tonight)*)$`,
);

/** "Ben needs picking up at 2", "he needs collecting at 4" */
const NEEDS_A_LIFT =
    /^(?<who>.+?) needs? (?:to be )?(?:picking up|picked up|collecting|collected|fetching|fetched)\b/,
  FETCHES = /^(?:pick up|collect|fetch|get)\b/i;

/** An appointment with the dentist is the dentist, and a shift is work. Without these two threads say the same. */
const SAYS_NOTHING = new Set([
  "appointment",
  "session",
  "the",
  "my",
  "our",
  "your",
  "a",
  "an",
  "today",
  "with",
  "lady",
  "man",
  "guy",
  "woman",
  "girl",
  "people",
  "place",
  "says",
  "said",
]);
const SAME_WORD: Record<string, string> = {
  shift: "work",
  office: "work",
  pickup: "pick",
  pickups: "pick",
  dropoff: "drop",
  doctors: "doctor",
  dentists: "dentist",
  docs: "doctor",
  doc: "doctor",
};
const wordsOf = (said: string) =>
  (
    flat(said)
      .replace(/'s\b/g, "")
      .replace(/\b(pick|drop)[- ](?:up|off)\b/g, "$1")
      .match(/[\p{L}\p{N}]+/gu) ?? []
  )
    .filter((w) => !SAYS_NOTHING.has(w))
    .map((w) => (Object.hasOwn(SAME_WORD, w) ? SAME_WORD[w]! : w));
/** What it is, in "client meeting", "meeting prep" and "dinner with Jo": the meeting, the prep and the dinner. */
function headOf(title: string): string | undefined {
  const first = wordsOf(title)[0];
  return first === "pick" || first === "drop"
    ? first
    : wordsOf(title.replace(/ (?:with|at|to|from|for|in|on|home|back|about|of) .*$| (?:home|back)$/i, "")).at(
        -1,
      );
}

/** Which of these a piece of the text gives a new time to. The nearest one, when it could be more of them. */
export function toldAgain<T>(
  low: string,
  piece: Piece,
  known: readonly { title: string; minute: number; of: T }[],
): { minute: number; of: T } | null {
  if (!piece.time || piece.isNext) return null;
  const words = flat(piece.words)
      .replace(/[^\p{L}\p{N}' -]+/gu, " ")
      .replace(/\s+/g, " ")
      .trim(),
    [lead] = new RegExp(`^${LEAD}`).exec(words)!;
  const child = NEEDS_A_LIFT.exec(words.slice(lead!.length))?.groups!.who;
  if (child)
    return (
      known.find(
        ({ title }) =>
          FETCHES.test(title) &&
          (/^(?:he|she|they)$/.test(child) || wordsOf(title).includes(child.replace(/^(?:my|our|the) /, ""))),
      ) ?? null
    );
  const news = NEW_TIME.exec(words)?.groups,
    said =
      news?.what ??
      (CORRECTS.test(lead!) || CORRECTS.test(low.slice(0, piece.from)) ? words.slice(lead!.length) : null);
  const what = said ? wordsOf(said) : [];
  if (!what.length) return null;
  const same = known.filter(({ title }) => {
    const words = wordsOf(title);
    return (
      what.every((w) => words.includes(w)) && (what.includes(headOf(title)!) || news?.offers !== undefined)
    );
  });
  const far = (minute: number) => {
    const apart = Math.abs(minute - piece.time!.start.minute) % HALF_A_DAY;
    return Math.min(apart, HALF_A_DAY - apart);
  };
  return same.sort((a, b) => far(a.minute) - far(b.minute))[0] ?? null;
}

/** "Nina says 4 is better", "the client wants to push to half 11": no sentence we know, but it names what they told us before, and an hour. */
export function namedIn<T>(said: string, known: readonly { title: string; of: T }[]): T | null {
  const heard = new Set(wordsOf(said)),
    points = (title: string) => wordsOf(title).filter((word) => word.length > 2 && heard.has(word)).length;
  const [best] = [...known].sort((a, b) => points(b.title) - points(a.title));
  return best && points(best.title) > 0 ? best.of : null;
}

const HALF_A_DAY = 12 * 60;
/** "The exam starts at 10", when that is what they said before. */
export const isSameTime = ({ start, end }: Time, minute: number): boolean =>
  end === null && start.minute % HALF_A_DAY === minute % HALF_A_DAY;
