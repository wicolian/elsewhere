// Somebody comes to your home, and you say in a second sentence from when until when you have to be there. That is one visit
// with its hours. And what somebody answers to "When is the plumber coming?" is about the plumber, and about nothing else.
const TIME = String.raw`(?:\d{1,2}(?:[:.]\d{2})?(?:\s?[ap]\.?m\b)?|noon|midday|midnight)`,
  SPAN = String.raw`(?:from |between )?${TIME}\s?(?:to|until|till?|and|[-–])\s?${TIME}`,
  DAY = "(?: today| tomorrow)?",
  COMING = "(?:coming|comes|visiting|visits|due)";
const NO_NAME = String.raw`(?:i|i'?m|we|he|she|they|it|who|nobody|no|not|never|is|are|was|isn['’]?t|aren['’]?t|\w+n['’]t|longer|and|so|because)\b`,
  WORD = String.raw`(?!${NO_NAME})[\p{L}'’-]+?`,
  WHO = `${WORD}(?: ${WORD}){0,3}?`,
  COMES = `(?:is |are |['’]s )?${COMING}(?: over| round| around| by| here| home)?${DAY}`,
  STAY = String.raw`(?:(?:i|we|someone|somebody|one of us)(?:['’]ve)? )?(?:(?:have|has|needs?|must|should|got|gotta|to) )+(?:be|stay|wait) (?:at home|home|in|here|there)(?: for (?:him|her|them|it|that|this))?${DAY}`;
const START = String.raw`(?<=^|[.,;!\n]\s*|\b(?:and|but|because|as|since|so) )`,
  NEXT = String.raw`\s*(?:[.,;!\n]+\s*)?(?:(?:and|so|then|because|as|since) )?`;
/** What is not marked `out` says it all. */
const WAYS = [
  `${START}(?<a>${WHO} ?${COMES})(?<out>${NEXT}${STAY},?)(?<b> ${SPAN})`,
  `${START}(?<a>${WHO} ?${COMES})(?<out>${NEXT})(?<b>${SPAN})(?<over>,? ${STAY})`,
  `${START}(?<out>${STAY},? )(?<a>${SPAN})(?<over>${NEXT})(?<b>${WHO} ?${COMES})(?! (?:at|from|between|around|\\d))`,
].map((way) => new RegExp(way, "iu"));

const blank = (words = "") => " ".repeat(words.length);
/**
 * "The plumber is coming. I have to be at home from 10:30 until 2" is "The plumber is coming from 10:30 until 2". Every
 * letter stays where it was, because what is read is shown in their own text.
 */
export const asOneVisit = (text: string): string =>
  WAYS.reduce(
    (all, way, i) =>
      all.replace(way, (...found) => {
        const { a = "", b = "", out, over } = found.at(-1) as Record<string, string | undefined>;
        return i === 0
          ? `${a}${blank(out)}${b}`
          : i === 1
            ? `${a}${blank(out)}${b}${blank(over)}`
            : `${blank(out)}${a}${blank(over)}${b}`;
      }),
    text,
  );

const WHEN = [
  /^(?:When|What time) (?:is|are) (?<what>.+?)(?<comes> coming| due| here)?\?$/i,
  /^(?:When|What time) (?:does|do|will) (?<what>.+?)(?<comes> come| arrive| be here)\?$/i,
  /^What time do you want to (?<what>.+)\?$/i,
  /^I still need the hours for (?<what>.+?)(?<comes> to come)?\. /,
];
/** They were asked for the hours of something, and what they type next can be the answer. */
export const asksWhen = (question: string): boolean => WHEN.some((one) => one.test(question));

/** "3 to 8 pm" is all in the afternoon, and "11 to 2 pm" begins before noon. */
const inFull = (hours: string) =>
  hours.replace(
    /^((?:from |between )?)(\d{1,2})((?:[:.]\d{2})?)(\s?(?:to|until|till?|and|[-–])\s?)(\d{1,2})((?:[:.]\d{2})?)\s?([ap])\.?m\b\.?$/i,
    (
      all,
      says: string,
      from: string,
      past: string,
      to: string,
      until: string,
      minutes: string,
      half: string,
    ) => {
      if (+from > 12 || +until > 12) return all;
      const isSame = +from % 12 < +until % 12 || (+from % 12 === +until % 12 && past < minutes);
      const other = /p/i.test(half) ? "am" : "pm",
        same = `${half.toLowerCase()}m`;
      return `${says}${from}${past} ${isSame ? same : other}${to}${until}${minutes} ${same}`;
    },
  );
const span = (hours: string) => (/^(?:from|between)/i.test(hours) ? hours.toLowerCase() : `from ${hours}`);
const found = (text: string) =>
  (new RegExp(SPAN, "i").exec(text) ??
    new RegExp(String.raw`(?<![\d:.])${TIME}`, "i").exec(text))?.[0].trim();
/**
 * Question and answer as whole sentences, for the rules to read. More than one, because a plumber comes and a lunch is. Empty
 * when no hour is in it.
 */
export function answersTo(question: string, text: string): string[] {
  const { what, comes } = WHEN.map((one) => one.exec(question)?.groups).find((one) => one) ?? {},
    hours = found(text);
  if (!what || !hours) return [];
  const isSpan = new RegExp(`^${SPAN}$`, "i").test(hours),
    at = isSpan ? span(inFull(hours)) : `at ${hours}`,
    name = what.replace(/^["“](.+)["”]$/, "$1");
  const both = [`${name} is coming ${at}`, `${name} ${at}`];
  return comes ? both : both.reverse();
}
/** The same question in other words. */
export function askAgain(question: string): string {
  const { what, comes } = WHEN.map((one) => one.exec(question)?.groups).find((one) => one) ?? {};
  return `I still need the hours for ${what}${comes ? " to come" : ""}. Try: 10:30 to 2.`;
}

const BARE = new RegExp(
  String.raw`^\s*(?:it['’]?s |it is |at |around |about |by |from |between )*(?:${SPAN}|${TIME})(?: today)?[\s.!]*$`,
  "i",
);
const WHENEVER =
  /^\s*(?:(?:it )?(?:does\s?n['’]?t|don['’]?t) (?:really )?(?:matter|mind|care)|(?:i )?(?:do\s?n['’]?t|don['’]?t) (?:really )?(?:know|mind|care)|(?:at )?any ?time(?: (?:is fine|works|today|will do))?|when ?ever(?: (?:you (?:like|want)|it fits|works|is fine|suits))?|you (?:pick|choose|decide)|up to you|no idea|not sure|flexible|(?:some ?time )?today|idk)[\s.!]*$/i;
/** They leave the hour to us. */
export const isWhenever = (text: string): boolean => WHENEVER.test(text);
/** Hours, and not a word about what they are for. */
export const isOnlyHours = (text: string): boolean => BARE.test(text);
