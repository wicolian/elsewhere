// The same news in the words the rest of the rules knows. Every letter that is left stays where it was, because what is read is
// shown in their own text. So nothing gets longer here.
const HOUR = String.raw`(?:\d|noon|midday)`;
/** "The florist can only have the flowers ready after 12" is about the flowers: they won't be ready until 12. */
const HAS_READY = new RegExp(
  String.raw`(?<=^|[.,;!\n] ?|\b(?:and|but) )(?:(?:the|my|our) )?(?!(?:i|we|to|have)\b)[\p{L}'’]+(?: [\p{L}'’]+)? (?:can|will|could|says? (?:they|he|she) can|['’]ll)(?: only| now| just)? (?:have|get) (?<what>(?:the|my|our) [\p{L}]+(?: [\p{L}]+)?) (?:ready|done|finished)(?: only)? (?:after|from|at|by|until|till|around|about)(?= ${HOUR})`,
  "giu",
);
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

export const reworded = (text: string): string =>
  text
    .replace(HAS_READY, (all, ...found) => {
      const { what } = found.at(-1) as { what: string };
      const now = "won't be ready until",
        room = all.length - what.length;
      return room > now.length ? what + now.padStart(room) : all;
    })
    .replace(
      ON_THE_GATE,
      (_, before: string, digits: string) => (/^no/i.test(before) ? wide(before) : before) + wide(digits),
    );
