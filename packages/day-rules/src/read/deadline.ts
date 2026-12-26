// "My boss Vilma wants the report by 4", "the slides have to be with Bruno by 4", "send the invoice to Bruno by 4". What has
// to be ready, and who is waiting for it: only they can give more time.
import { kindOf } from "../kinds.ts";
import type { Person } from "../types.ts";
import type { People } from "./people.ts";

/** "My boss Vilma", and not "Vilma is" */
const WHO =
  "(?:(?:my|our|the) )?[\\p{L}'-]+(?: (?!(?:is|has|would|also|really|still|now|just|must|wants?|wanted|needs?|needed|likes?|expects?|asks?|asked)\\b)[\\p{L}'-]+)?";
const AND = "^\\W*(?:(?:and|but|so|also|then|plus)\\s+)*";
const WANTS = new RegExp(
  `${AND}(?<who>${WHO})(?:'s| is| has| would)? (?:(?:also|really|still|now|just) )*(?:wants?|wanted|needs?|needed|likes?|expects?|expecting|asks? for|asked for|asking for|waiting for|waiting on|must have|(?:asked|told|begged)(?= me to\\b)) (?!to\\b)(?<what>.+?)\\s*$`,
  "iu",
);
/** "Vilma wants me to finish the report", "Vilma wants the report done" */
const BESIDES = /(?: (?:now|too|as well|instead|already|today|please|though|after all))+$/i,
  ME_TO = /^(?:me|us) to /i,
  DONE =
    "(?:done|finished|ready|completed?|over|in|back|out|handed in|submitted|sent(?: off| out| over)?|delivered|posted|printed)",
  IS_DONE = new RegExp(` ${DONE}$`, "i");
const HAS_TO_BE = new RegExp(
  `${AND}(?<what>.+?)(?: (?:has|have|needs?|must|should|ought|is|are|got))+(?: to)?(?: be)? (?:${DONE}|(?=(?:with|at) ))(?: ?(?:with|at|to|for) (?<who>${WHO}))?\\s*$`,
  "iu",
);
const IS_SOMEBODY =
    /^(?:(?:my|our) )?\p{Lu}[\p{L}'-]+$|^(?:i|we|you|he|she|they|it|everyone|everybody|(?:my|our) \p{L}+)$/iu,
  CAN_BE_SOMEBODY = /\b(?:in|back|out|ready|done|over|finished)\s*$/i;

const PRONOUN =
    /^(?:i|we|you|it|there|that|this|who|which|he|she|they|somebody|someone|everybody|everyone)$/i,
  HE = /^(?:he|she|they)$/i;
/** "Client" is also a meeting with one. */
const WORKS = /^(?:(?:my|our|the) )?(?:boss|manager|client|customer)\b/i;
/** What they are to you, in front of the name they go by. */
const BY_ROLE = /^(?:(?:my|our|the) )?\p{L}+ (?<name>[\p{L}'-]+)$/iu;
/** Whoever waits for an invoice is nobody you ask to fetch a parcel, as long as that is all we know of them. */
const personIn = (said: string, people: People): Person | null =>
  people.find(BY_ROLE.exec(said)?.groups!.name ?? said, { side: "work" });
const nameIn = ({ name }: Person) => name.replace(/^Your /, "my ").replace(/^The /, "the ");

export type Deadline = { words: string; to: Person | null };

/** The thing that somebody wants by then, in the words of a list: "the report for Vilma". `words` is what they said, without the hour. */
export function deadlineIn(words: string, people: People): Deadline {
  const wants = WANTS.exec(words)?.groups;
  if (wants) {
    const who = wants.who!,
      what = wants.what!.replace(BESIDES, "").replace(ME_TO, "").replace(IS_DONE, "");
    if (HE.test(who)) return { words: what, to: null };
    // "The car needs fuel", "I need the slides"
    const to = PRONOUN.test(who) || (kindOf(who) && !WORKS.test(who)) ? null : personIn(who, people);
    if (to && to.role !== "child" && to.role !== "you") return { words: `${what} for ${nameIn(to)}`, to };
  }
  const has = HAS_TO_BE.exec(words)?.groups;
  // "Leo has to be in by 4" is about Leo, and "the car has to be at the garage" about the garage.
  const isSomebody =
    has && IS_SOMEBODY.test(has.what!) && !kindOf(has.what!) && (has.who || CAN_BE_SOMEBODY.test(words));
  if (has && !isSomebody) {
    if (!has.who) return { words: has.what!, to: null };
    const to = personIn(has.who, people);
    if (to?.role === "adult" || to?.role === "desk") return { words: `${has.what} for ${nameIn(to)}`, to };
  }
  return { words, to: null };
}

/** "Buy flowers for Mum before 4": Mum did not ask for them by then. The shop closes. */
const IS_SHOPPING = /^(?:buy|get|pick|collect|fetch|order|shop|cook|bake|book|call|ring|visit|meet)\b/i,
  IS_A_WAY =
    /^(?:go|get|run|drive|head|walk|take|drop|call|talk|speak|ride|travel|fly|move|pick|collect|fetch)\b/i;
const NAMED = "(?<who>(?:(?:my|our|the|your) )?[\\p{L}'-]+(?: \\p{Lu}[\\p{L}'-]+)?)$";
const FOR = new RegExp(` for ${NAMED}`, "iu"),
  TO = new RegExp(` to ${NAMED}`, "iu");
const TO_SOMEBODY =
  /^(?:\p{Lu}|(?:(?:my|our|the|your) )?(?:boss|manager|client|customer|editor|teacher|professor|tutor|accountant|lawyer|solicitor|landlord|agent|agency|council|school|bank)\b)/u;

/** Who waits for it, when the thing itself says so: "slides for Bruno", "send the invoice to Bruno". */
export function waitsFor(title: string, people: People): Person | null {
  const to = IS_A_WAY.test(title) ? null : TO.exec(title)?.groups!.who,
    who = to && TO_SOMEBODY.test(to) ? to : IS_SHOPPING.test(title) ? null : FOR.exec(title)?.groups!.who;
  if (!who) return null;
  const name = who.replace(/^(?:my|our|the|your) /i, "").toLowerCase();
  const known = people.all.find((one) =>
    [name, `your ${name}`, `the ${name}`].includes(one.name.toLowerCase()),
  );
  const person = known ?? personIn(who, people);
  return person && (person.role === "adult" || person.role === "desk") ? person : null;
}

/** "The post office closes at 4 and I need to send a parcel": what they do there has to be done by then. */
const DONE_THERE: readonly (readonly [place: RegExp, what: RegExp])[] = [
  [/\bpost office\b/i, /\b(?:parcels?|packages?|letters?|post|stamps?|passport|send)\b/i],
  [/\bbank\b/i, /\b(?:cheques?|deposit|transfer|cash|card|pay in|account)\b/i],
  [/\b(?:pharmacy|chemist)\b/i, /\b(?:medicine|prescriptions?|pills|tablets|meds|antibiotics|inhaler)\b/i],
  [/\b(?:dry )?cleaners?\b/i, /\b(?:suit|dress|shirts?|coat|jacket|trousers|clothes)\b/i],
  [/\bgarage\b/i, /\b(?:car|van|bike)\b/i],
  [/\blibrary\b/i, /\bbooks?\b/i],
  [
    /\b(?:shops?|supermarket|market|store|bakery|florist|butcher)\b/i,
    /\b(?:buy|shopping|groceries|cake|bread|flowers|meat)\b/i,
  ],
];
export const isDoneThere = (place: string, what: string) =>
  DONE_THERE.some(([there, does]) => there.test(place) && does.test(what));
