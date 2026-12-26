import { literal } from "../literal.ts";
import { aboutChild } from "../fixed.ts";
import { isFamily } from "../measure.ts";
import { problems } from "../problems.ts";
import type { Day, Person } from "../types.ts";
import { isErrand } from "../words.ts";

const RELATION =
  "(?:step)?(?:mum|mom|mother|dad|father|sister|brother)(?:[ -]in[ -]law)?|gran|granny|grandma|grandmother|nan|nana|grandpa|grandad|granddad|grandfather|wife|husband|partner|girlfriend|boyfriend|fianc[eé]e?|aunt|auntie|uncle|cousin|nanny|au pair|(?:baby ?)?sitter|child ?minder|godmother|godfather|godparent";
/** What a friend does who helps, whatever it is about. */
const HELP =
  "helps?|babysits?|babysitting|steps? in|looks? after|looking after|minds?|minding|picks? up|picking up|(?:be )?(?:around|available|free|at home)|happy to|offered";
/** "Can take Leo" is help. "Can take minutes" is not. */
const WITH_A_CHILD =
  "(?:takes?|taking|picks?|picking|fetch(?:es)?|fetching|collects?|collecting|gets?|brings?|bringing|drops?|dropping|watch(?:es)?|watching|has|have|having|drives?|driving|stays?|staying|sits?|walks?)(?: (?:up|off|over|home|with|the|my|our|for))*";
const KIDS = "kids?|child(?:ren)?|baby|toddler|twins|boys|girls|son|daughter|him|her|them";
/** You are there for the birthday of somebody who is close to you. */
const THEIR_DAY = /\b(?:birthday|bday|anniversary)\b/i;
const MAY =
  "(?:(?: (?:can|could|will|might|would|is|are|also|always|usually|often|sometimes|probably|maybe|then|going to|able to|offered to)(?!['’]t| not)|['’](?:ll|s|re|d))*)";

/** "My sister Pip", "Pip, my sister", "Pip can help", "lunch with Pip, who can take Leo after". */
function isSaidToBeClose(text: string, name: string, children: readonly string[]): boolean {
  const them = whole(literal(short(name))),
    child = whole([...children.map((one) => literal(short(one))), KIDS].join("|"));
  const helps = `${MAY} (?:${whole(HELP)}|${WITH_A_CHILD} ${child})`;
  return [
    `${whole(RELATION)},? (?:is |called |named )?${them}`,
    `${them}(?:,|,? (?:who )?is|['’]s|,? who['’]s)? (?:my|our) (?:\\p{L}+ )?${whole(RELATION)}(?!['’])`,
    `${them} \\((?:(?:my|our|the) )?${whole(RELATION)}\\)`,
    `${them}(?:(?:,| and| &| or) [\\p{L}-]+)*(?:,? who)?${helps}`,
    `(?:help from|ask|leave ${child} with) ${them}`,
    // Whoever "she" is, somebody can help. Better to ask one too many than to be sure of nobody.
    `${whole("he|she|they|both")}${helps}`,
  ].some((way) => new RegExp(way, "iu").test(text));
}
const whole = (words: string) => `(?<![\\p{L}\\p{N}])(?:${words})(?![\\p{L}\\p{N}])`;
const short = (name: string) => name.replace(/^(?:The|Your) /, "");

/** The day fell apart before these words. Then we have asked who could help, and whoever is new in them is an answer. */
export const isInTrouble = (before: Day) => before.wrong !== null || problems(before).length > 0;

/**
 * Whom somebody only meets today: Pip from lunch does not fetch their child from school. That is until a word about them
 * makes them family, or somebody who helps. `helps` are those who gave hours in which they can.
 */
export function whoIsOnlyMet(before: Day, day: Day, text: string, helps: readonly string[] = []): Person[] {
  const said = text.replace(/\s+/g, " ").replace(/’/g, "'");
  const children = day.people.filter(({ role }) => role === "child").map(({ name }) => name);
  const isClose = ({ key, name }: Person) =>
    isFamily(name) ||
    helps.includes(key) ||
    day.things.some(
      (thing) =>
        thing.doer === key ||
        (thing.with.includes(key) &&
          (isErrand(thing.title) || aboutChild(day, thing) || THEIR_DAY.test(thing.title))),
    ) ||
    isSaidToBeClose(said, name, children);
  const isAnswer = isInTrouble(before);
  return day.people.map((one) => {
    const known = before.people.find(({ key }) => key === one.key);
    if (known) return known.met && isClose(one) ? { ...one, met: false } : one;
    if (isAnswer || one.role !== "adult" || one.side !== "home" || isClose(one)) return one;
    return day.things.some((thing) => thing.with.includes(one.key)) ? { ...one, met: true } : one;
  });
}
