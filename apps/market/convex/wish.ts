// What a question asks for, as far as plain rules can tell. Agents with a model read the question themselves, but the
// bans here hold for them too: a lever nobody wants pulled is not offered as a tool.
import { ISLES, LEVERS } from "market-sim";
import type { IsleId } from "market-sim";
import type { Wish } from "./schema";

/** Words for each lever, and how to name the ban back to the visitor. */
const TOPICS: [words: RegExp, levers: string[], ban: string][] = [
  [/\bhir(e|ing)\b|\bspend(ing)?\b|\bpay(ing)?\b/, ["hire_ferry", "call_in_riders"], "no hiring"],
  [/\bferr(y|ies)\b|\bboats?\b/, ["hire_ferry"], "no ferry"],
  [/\b(extra|more|new|additional) (riders?|people|staff)\b|\bcall(ing)? (in|anyone)\b/, ["call_in_riders"], "no extra riders"],
  [/\bmov(e|ing) (the |any )?riders?\b/, ["move_riders"], "no moving riders"],
  [/\bfees?\b|\bcharg(e|ing)\b|\bprices?\b/, ["set_fee"], "no fee changes"],
  [/\bpaus(e|ing)\b|\bclos(e|ing)\b|\bstop(ping)? (new )?orders\b|\bturn(ing)? (people|anyone|customers) away\b/, ["pause_orders"], "no pausing"],
  [/\bcancel\w*\b|\brefund\w*\b/, ["cancel_orders", "text_customers"], "no cancelling"],
  [/\btext(s|ing)?\b|\bmessag\w+\b/, ["text_customers"], "no texts"],
  [/\bpop.?ups?\b|\bkitchens?\b/, ["open_popup"], "no pop-up kitchens"],
  [/\bbatch\w*\b|\b(two|several|many) orders at (once|a time)\b/, ["set_batch"], "one order per trip"],
  [/\bpromis(e|es|ing) (longer|more)\b|\blonger (wait|promise)s?\b/, ["set_promise"], "no longer promises"],
];
const NOT = /\b(without|no|not|never|avoid|don'?t|do not|instead of|rather than)\b/;

const CARES: [words: RegExp, care: keyof Wish["care"], says: string][] = [
  [/\b(money|profit|cash|coins?|cheap\w*|cost\w*|budget|afford|earn\w*)\b/, "cash", "money counts double"],
  [/\b(on time|punctual|promises?|fast\w*|quick\w*|late)\b/, "time", "being on time counts double"],
  [/\b(happy|angry|anger|upset|kind|honest\w*|trust|unhappy|lost)\b/, "people", "keeping people happy counts double"],
];

export function readWish(question: string): { wish: Wish; heard: string[] } {
  const text = question.toLowerCase().replace(/\u2019/g, "'");
  const heard: string[] = [];
  const banned = new Set<string>();
  // "Keep Kilnhill fed without hiring anyone or texting people, but open a kitchen": a ban ends where its clause ends.
  for (const clause of text.split(/[.,;:!?]|\bbut\b|\bwhile\b|\band (?=(keep|feed|open|make|get|let)\b)/)) {
    const at = clause?.search(NOT) ?? -1;
    if (at < 0) continue;
    for (const [words, levers, ban] of TOPICS) if (words.test(clause.slice(at)) && levers.some((name) => !banned.has(name))) {
      levers.forEach((name) => banned.add(name));
      heard.push(ban);
    }
  }
  const focus = (Object.keys(ISLES) as IsleId[]).find((isle) => text.includes(ISLES[isle].name.toLowerCase())) ?? null;
  if (focus) heard.push(`${ISLES[focus].name} first`);

  const spend = text.match(/\b(?:under|below|at most|up to|less than|no more than|max(?:imum)?(?: of)?|only) (\d{1,5})\b(?! ?(?:minutes?|min|riders?|orders?|pm|%|percent))/);
  const budget = spend ? Number(spend[1]) : null;
  if (budget !== null) heard.push(`at most ${budget} coins on hiring`);

  const care = { time: 1, cash: 1, people: 1 };
  // "Spend at most 300 coins" is a limit, not a love of money.
  const rest = spend ? text.replace(/\b(spend\w*|coins?|cost\w*|budget)\b/g, "") : text;
  for (const [words, what, says] of CARES) if (words.test(rest)) {
    care[what] = 2;
    heard.push(says);
  }
  return { wish: { banned: [...banned], focus, care, budget, storm: /\b(storm|bridge|rain|flood)\w*\b/.test(text) }, heard };
}

export const allowed = (wish: Wish) => LEVERS.filter((lever) => !wish.banned.includes(lever.name));
