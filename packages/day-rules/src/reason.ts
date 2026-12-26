import type { Day, Person } from "./types.ts";
import { isDear, personOf, toMe } from "./words.ts";

const ILL =
  /\b(?:fevers?|sick|ill|unwell|flu|cold|cough\w*|temperature|vomit\w*|thr[eo]w(?:ing)? up|stomach|tummy|bug|pox|covid|rash|infection|headache|migraine|dizzy|lice|poorly|pain|injur\w*|hurt|sprain\w*|depress\w*|anxi\w*|panic|period|pregnan\w*|hung ?over|exhausted)\b/i;
/** A sprained ankle is no illness, and a broken one is none either. */
const HURT =
  /\b(?:injur\w*|hurt|sprain\w*|twist\w*|fractur\w*|(?:broke|broken|tore|pulled|cut|burnt|burned) your)\b/i;
const WORSE =
  /\b(?:hospital|ambulance|emergency|a ?& ?e|accident|surgery|operation|died|dead|death|passed away|funeral|cancer|stroke|heart attack|broke (?:his|her|their|my|your|an?) (?:arm|leg|wrist|foot|ankle|hip|hand|finger|nose|back))\b/i;
const CHILD = /\b(?:child|children|kids?|son|daughter|baby|toddler)\b/i;
const YOU =
  /^you\b|\byou (?:have|feel|woke|are|threw|broke|got)\b|\byour (?:head|back|stomach|leg|arm|foot|hand)\b/i;

/**
 * Why your day changed, for one person. Always the true reason. Family and friends hear it as you told it.
 * Somebody from work hears that your child is ill, and not how high the fever is.
 */
export function reason(day: Day, to: Person, wrong: string): string {
  if (isDear(day, to.key) || !(ILL.test(wrong) || WORSE.test(wrong))) return toMe(wrong);
  if (YOU.test(wrong)) return HURT.test(wrong) ? "I hurt myself." : "I am ill today.";
  const isNamed = (p: Person) =>
    new RegExp(`\\b${p.name.replace(/^(?:The|Your) /, "").replace(/[^\p{L}\p{N} ]/gu, ".")}\\b`, "iu").test(
      wrong,
    );
  const who = day.people.find((p) => p.role !== "you" && isNamed(p));
  if (WORSE.test(wrong)) return "There is an emergency in my family.";
  if (who?.role === "child" || CHILD.test(wrong)) return "My child is ill.";
  return who && personOf(day, who.key)?.side === "work" ? toMe(wrong) : "Somebody in my family is ill.";
}
