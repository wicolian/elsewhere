// The same news in the words the rest of the rules knows. Every letter that is left stays where it was, because what is read is
// shown in their own text. So nothing gets longer here.
import { literal } from "../literal.ts";

/** What we say instead. */
const READY = "won't be ready until";
/** They never said it like that. */
export const isReworded = (said: string, typed: string) =>
  said.includes(READY) && !typed.toLowerCase().replace(/’/g, "'").includes(READY);

const HOUR = String.raw`(?:\d|noon|midday)`;
/** "The florist can only have the flowers ready after 12" is about the flowers: they won't be ready until 12. */
const HAS_READY = new RegExp(
  String.raw`(?<=^|[.,;!\n] ?|\b(?:and|but) )(?:(?:the|my|our) )?(?!(?:i|we|to|have)\b)[\p{L}'’]+(?: [\p{L}'’]+)? (?:can|will|could|says? (?:they|he|she) can|['’]ll)(?: only| now| just)? (?:have|get) (?<what>(?:the|my|our) [\p{L}]+(?: [\p{L}]+)?) (?:ready|done|finished)(?: only)? (?:after|from|at|by|until|till|around|about)(?= ${HOUR})`,
  "giu",
);
/**
 * "The vet can only get here between 11 and 12", "the seller at Park Row can only show us round after 3", "the drummer can only make
 * it after 12". When that is somebody a thing on the day waits for, the thing begins at that hour and no sooner.
 */
const CAN_ONLY = new RegExp(
  String.raw`(?<=^|[.,;:!\n] ?|\b(?:and|but|because|as|so|cos) )(?:(?:the|my|our) )?(?!(?:i|we|to|have|he|she|they|it)\b)(?<who>[\p{L}]+(?: [\p{L}]+)?)(?: (?:at|for|of|from) (?<of>[\p{L}]+(?: [\p{L}]+)?))? (?:says? (?:they|he|she) )?(?:can|will|could|['’]ll)(?: only| now| just)+ (?:come|get|make|show|see|meet|do|be|arrive|start|take|fit)(?: (?:it|me|us|him|her|them|round|around|here|there|over|out|in|free|to))*(?: any ?time| some ?time)? (?:after|from|between|at) (?<hour>\d{1,2}(?:[:.]\d{2})?(?: ?[ap]m\b)?|noon|midday)(?: ?(?:and|to|-) ?(?:\d{1,2}(?:[:.]\d{2})?(?: ?[ap]m\b)?|noon|midday))?(?![\p{L}\d])`,
  "giu",
);
/** Who is waited for, when the day only has the name of what they do together. */
const TOGETHER: readonly [RegExp, RegExp][] = [
  [
    /\b(?:drummer|singer|bassist|guitarist|pianist|band|conductor)$/i,
    /\b(?:rehearsal|band practice|choir|gig|sound ?check)\b/i,
  ],
  [
    /\b(?:coach|trainer|instructor)$/i,
    /\b(?:training|practice|gym|driving lesson|swimming|football|tennis)\b/i,
  ],
];
/** The words the day has for it, or null when nothing on it waits for them. */
const waitsFor = (who: string, day: string): string | null => {
  const together = TOGETHER.find(([is]) => is.test(who));
  if (together) return together[1].exec(day)?.[0] ?? null;
  const last = who.split(" ").at(-1)!;
  return (
    [who, last].find((one) => new RegExp(`(?<!\\p{L})${literal(one)}(?!\\p{L})`, "iu").test(day)) ?? null
  );
};
/** "Hedge at no 4 10.30": the four is on the gate. */
const ON_THE_GATE =
  /\b((?:no\.?|number|flat|unit|room|apt|apartment|house|gate|platform) )(\d{1,3})(?= (?:at |from |- ?)?\d)/giu;
/** The same letter or digit in another alphabet. Nothing that looks for an hour, or for a "no", finds it. */
const WIDE = "０".codePointAt(0)! - "0".codePointAt(0)!;
const wide = (said: string) =>
  said.replace(/[\da-z]/gi, (one) => String.fromCodePoint(one.codePointAt(0)! + WIDE));
/** As they typed it. */
export const narrow = (said: string) =>
  said.replace(/[０-９Ａ-Ｚａ-ｚ]/g, (one) => String.fromCodePoint(one.codePointAt(0)! - WIDE));

const THE_HOUR = String.raw`\d{1,2}(?:[:.]\d{2})?(?: ?[ap]\.?m\b\.?)?`;
/**
 * "5 pm collect the dry cleaning before the shop closes at 6": it is at five, and that the shop closes later changes nothing. Read
 * as an hour of its own, it is the same errand twice. Without an hour before it, the closing hour says until when it can be.
 */
const CLOSES_LATER = new RegExp(
  String.raw`(?<=^|[.,;!?\n] ?)(?<it>[^.,;!?\n]*?\b(?<at>${THE_HOUR})(?![\d:])[^.,;!?\n\d]*?)(?<why>,? (?:(?:because|as|since|and|but) )?(?<before>before )?(?:the |my |our |their )?(?:(?!before\b)[\p{L}'’]+ ){0,2}?(?:[\p{L}'’]+|they|it) (?:closes?|shuts?)(?: up)? (?:at |by )?(?<closes>${THE_HOUR}))(?=\s*(?<then>$|[.,;!?\n]))`,
  "giu",
);
/** "My work now runs until 6", "the call now runs from 3 pm until 6 pm": that is no other thing on the day. It will run until six. */
const NOW_RUNS = new RegExp(
  String.raw`\bnow (?:runs|lasts|goes)(?: on)?(?: from ${THE_HOUR})?(?= (?:until|till|til|to) (?:\d|noon|midday|midnight))`,
  "giu",
);
const WILL_RUN = "will run";
const AN_ERRAND =
  /\b(?:pick(?:ing)? up|collect(?:ing)?|get|getting|buy(?:ing)?|send(?:ing)?|post(?:ing)?|drop(?:ping)?|return(?:ing)?|fetch(?:ing)?|take|taking|bring(?:ing)?)\b/i;
const HALF_A_DAY = 12 * 60;
/** Minutes on the face of a clock: whether it is morning or evening is often not said. */
const onTheClock = (hour: string): number => {
  const [, h, m = "0"] = /^(\d+)(?:[:.](\d+))?/.exec(hour)!;
  return (Number(h) * 60 + Number(m)) % HALF_A_DAY;
};

/** `titles`: what the day has already, when this is news about a day we know. */
export const reworded = (text: string, titles: readonly string[] = []): string =>
  text
    .replace(NOW_RUNS, (all) => WILL_RUN.padStart(all.length))
    .replace(CLOSES_LATER, (all, ...found) => {
      const { it, at, why, before, closes, then } = found.at(-1) as Record<string, string | undefined>;
      const isLater = (onTheClock(closes!) - onTheClock(at!) + HALF_A_DAY) % HALF_A_DAY <= HALF_A_DAY / 2;
      return isLater && at !== closes && (before || (then !== "," && AN_ERRAND.test(it!)))
        ? it! + " ".repeat(why!.length)
        : all;
    })
    .replace(CAN_ONLY, (all, ...found) => {
      const { who, of, hour } = found.at(-1) as { who: string; of?: string; hour: string };
      const it = waitsFor(of ?? who, [...titles, text.slice(0, text.indexOf(all))].join(". "));
      if (!it) return all;
      const now = ` ${READY} ${hour}`,
        room = all.length - it.length;
      return room < now.length ? all : it + now.padStart(room);
    })
    .replace(HAS_READY, (all, ...found) => {
      const { what } = found.at(-1) as { what: string };
      const room = all.length - what.length;
      return room > READY.length ? what + READY.padStart(room) : all;
    })
    .replace(
      ON_THE_GATE,
      (_, before: string, digits: string) => (/^no/i.test(before) ? wide(before) : before) + wide(digits),
    );
