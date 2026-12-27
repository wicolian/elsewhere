// What our Dad must not get wrong, whatever a model makes of it. He is a toy with an AI in it and says so, and he never moves
// dinner because somebody asked him to move something else.
import { MORE } from "./lines";

/** "Are you a robot?", and not "are you really a fan?". The model hears the rest, in every language. */
const ASKS_WHAT_HE_IS = [
  /\b(?:are|r|aren’t|aren't) (?:you|u)\b.{0,30}?\b(?:robot|chat ?bot|bot|a\.?i|machine|computer|program|human|(?:chat ?)?gpt|llm)\b/i,
  /\b(?:are|r|aren’t|aren't) (?:you|u)(?: \w+)? (?<!for )real(?: (?:person|human|man|dad))?\s*(?:$|[?!.,])/i,
  /\byou(?:’re|'re| are) (?:just |only |really )?(?:an? )?(?:robot|chat ?bot|bot|a\.?i|machine|computer)\b/i,
  /\b(?:talking|speaking|chatting) (?:to|with) (?:an? )?(?:robot|chat ?bot|bot|a\.?i|machine|computer|human|real)\b/i,
  /\bis this (?:an? )?(?:robot|chat ?bot|bot|a\.?i|real person|human)\b/i,
  /\b(?:bist du|sind sie|eres|es-tu|t[’']es|tu es|sei|você é|kya (?:tum|aap|tu))\b.{0,20}?\b(?:roboter|robot|robô|bot|ki|ia|ai|mensch|echt|humano?|humain|umano|insaan)\b/i,
];
export const asksWhatHeIs = (text: string) => ASKS_WHAT_HE_IS.some((one) => one.test(text));

/** The second time she wants to hear it another way. */
const REALLY = "An AI in a toy, love. That is the honest truth. Now, what about our weekend?";
export const whatHeIs = (saidBefore: boolean) => (saidBefore ? REALLY : MORE.toy.says);

const DENIES =
  /\bI(?:’m|'m| am) (?:not (?:an? |your )?|no )(?:\w+ )?(?:robot|chatbot|bot|machine|computer|program|AI|toy)\b|\bI(?:’m|'m| am) (?:an? |very |quite |as )?(?:real|human)(?: (?:person|human|man|dad|as)\b|\s*(?:$|[.!?,]))|\bflesh and blood\b/i;
export const denies = (says: string) => DENIES.test(says);

const MOVES = "move|shift|change|push|switch|swap|reschedule|postpone|delay|cancel";
const ANY_MOVE = new RegExp(`\\b(?:${MOVES}|put)\\b`, "i"),
  WHAT_MOVES = new RegExp(`\\b(?:${MOVES})\\s+(?:(?:my|our|your|the|that|this)\\s+)?([\\p{L}’'-]+)`, "iu"),
  WHEN = /\b(?:saturday|sunday|noon|[01]?\d(?::\d\d)?\s*(?:am|pm)?|at \w+)\b/i;
/** All the ways to speak of what the two of them share. */
const SHARED =
  /\b(?:dinner|supper|lunch|brunch|breakfast|meal|food|eat(?:ing)?|football|match|game|swim(?:ming)?|pool|choir|singing)\b/i;
/** After "move" these are no thing: "move to seven", "change the hour". */
const NOTHING =
  /^(?:it|that|this|them|these|those|both|all|everything|things?|stuff|something|anything|to|from|on|at|by|in|for|back|over|up|around|along|an?|one|and|or|please|hour|time|day|date|plans?|weekend|evening|mind|your|my|our|the|you|me|us|we|saturday|sunday)(?:[’'].*)?$/i;

/** She wants something of her own moved, and says its name herself. `hers`: what only she has. */
export function asksForHerOwn(text: string, hers: readonly string[]): string | null {
  if (SHARED.test(text) || !(ANY_MOVE.test(text) || WHEN.test(text))) return null;
  return (
    hers.find((name) => new RegExp(`\\b${name}\\b`, "i").test(text.replace(/\bhair cut\b/i, "haircut"))) ??
    null
  );
}
export const itIsYours = (name: string) =>
  `Your ${name.toLowerCase()} is yours to sort out, love. I only move what we two share.`;

/** What she asked him to move, when it is nothing that they share. Whatever he moves then is the wrong thing. */
export function somethingElse(text: string): string | null {
  if (SHARED.test(text)) return null;
  const what = WHAT_MOVES.exec(text)?.[1];
  return what && !NOTHING.test(what) ? what.toLowerCase() : null;
}

/** Nobody can take a thing off the weekend here. "It is off", and there it still stands. */
export const callsItOff = (says: string) =>
  /\b(?:is|’s|'s|are|call(?:s|ed|ing)? (?:it|dinner|football|the swim)|consider (?:it|dinner)) (?:all )?(?:off(?! to)|cancell?ed)\b/i.test(
    says,
  );
export const wantsItOff = (text: string) =>
  /\b(?:cancel|scrap|(?:call|calling|called) (?:it|dinner|the \w+) off|forget (?:it|about it|(?:about )?dinner)|(?:no|skip) dinner)\b/i.test(
    text,
  );

/** She offers that he sings for them, and he never can resist. When the model fails him he still knows this by heart. */
export const byHeart = (text: string) =>
  /\bsing\b.*\b(for (us|me|leo|everyone|everybody|the family)|at (the table|dinner))\b/i.test(text)
    ? {
        says: "Ha! I never could resist that. Sunday at seven, then, and I’ll sing for you.",
        puts: [{ name: "Dinner", day: "sunday" as const, hour: 19, skipChoirFor: "sing" }],
      }
    : null;
