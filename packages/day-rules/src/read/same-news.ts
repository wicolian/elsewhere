// One trouble has one headline. People tell the same thing twice ("the car broke down, my car wont start"), and a model
// that reads along tells it once more in words of its own.
import { HURT, ILL, NO_DRIVING, hasNoWheels } from "./sounds.ts";

/** They are in the sentence, and it says the same without them. */
const FILLING = new Set(
  "a an the my your our i i'm i've you you're you've we me it it's its is are am was be been has have had got just now so and but also really very still today oh no's".split(
    " ",
  ),
);
/** "Wont" and "won't" are one word, whatever the phone made of it. */
const flat = (said: string) =>
  said
    .toLowerCase()
    .replace(/[’‘`´]/g, "'")
    .replace(/[\s.!?,]+$/, "");
const wordsOf = (said: string) =>
  new Set(
    (flat(said).match(/[\p{L}\d][\p{L}\d':.]*/gu) ?? [])
      .map((word) => word.replace(/'s$/, "").replace(/[.:]+$/, ""))
      .filter((word) => !FILLING.has(word))
      .map((word) => word.replace(/'/g, "")),
  );
const VEHICLES = /\b(?:van|truck|lorry|bike|motorbike|moped|scooter)\b/;
const YOUR_BODY =
  /^\W*(?:(?:and|but|so|oh) )*(?:my|your) (?:back|neck|knee|leg|foot|ankle|hip|shoulder|arm|wrist|hand|head|eyes?|stomach|voice)\b/;
/** Whose illness it is. "Throwing up" is said by whoever is. */
const whose = (said: string) =>
  YOUR_BODY.test(flat(said))
    ? "you"
    : (/^\W*(?:(?:and|but|so|oh) )*(?:(?:my|our|the|poor|little) )?([\p{L}]+)/u.exec(flat(said))?.[1] ?? "");
const isAboutYou = (who: string) =>
  /^(?:i|you|your|my|feel\w*|throwing|vomiting|been|woke|have|had|got)$/.test(who);

/** Until when it is gone is no second trouble. */
const AT_THE_GARAGE =
  /\b(?:garage|mechanic|it|car|van|bike|they)\b.*\b(?:won't|wont|not|can't|only|until|till|til)\b.*\b(?:ready|fixed|back|done|mended)\b|\b(?:ready|fixed|back|done|mended) (?:until|till|til|at|by)\b/;
const isIll = (said: string) => ILL.test(flat(said)) || HURT.test(flat(said));

/** So many words more, and it is the same news with a bit of colour. */
const MORE = 2;
/** They can't drive, and that is all their bad back does to the day. */
export const isWhyNoDriving = (said: string, others: readonly string[]) =>
  isIll(said) && isAboutYou(whose(said)) && others.some((one) => one !== said && NO_DRIVING.test(flat(one)));
/** "The garage says it won't be ready till 5", after the car broke down. */
export const isMoreOnTheCar = (said: string, others: readonly string[]) =>
  AT_THE_GARAGE.test(flat(said)) &&
  !hasNoWheels(flat(said)) &&
  others.some((one) => one !== said && hasNoWheels(flat(one)));

/** Two sentences about one trouble. The hours in them count: "the bus is at 5" and "the bus is at 6" are two. */
export function isSameNews(one: string, two: string): boolean {
  const [a, b] = [wordsOf(one), wordsOf(two)];
  if (!a.size || !b.size) return flat(one).trim() === flat(two).trim();
  const [few, many] = a.size < b.size ? [a, b] : [b, a];
  const more = [...many].filter((word) => !few.has(word));
  if ([...few].every((word) => many.has(word)))
    return !more.length || (few.size > 1 && more.length <= MORE && !/\d/.test(more.join("")));
  if (hasNoWheels(flat(one)) && AT_THE_GARAGE.test(flat(two))) return true;
  if (/\d/.test(one + two)) return false;
  // "The car broke down" and "you have no car"
  const [low, lower] = [flat(one), flat(two)];
  if (hasNoWheels(low) && hasNoWheels(lower))
    return (VEHICLES.exec(low)?.[0] ?? "car") === (VEHICLES.exec(lower)?.[0] ?? "car");
  if (!isIll(low) || !(isIll(lower) || NO_DRIVING.test(lower))) return false;
  return whose(one) === whose(two) || (isAboutYou(whose(one)) && isAboutYou(whose(two)));
}

/** Every trouble once, in the words it was told in first. */
export const once = (sentences: readonly string[]): string[] =>
  sentences.reduce<string[]>(
    (told, says) => (says && !told.some((one) => isSameNews(one, says)) ? [...told, says] : told),
    [],
  );

const ENDS = /(?<=[.!?])\s+(?=\S)/;
/** What two readers say went wrong, as one headline. */
export const headline = (...says: readonly string[]): string =>
  once(says.flatMap((one) => one.split(ENDS))).join(" ");
