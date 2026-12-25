// What it means when somebody says no, in a sentence for the person whose day it is. It is worked out when the question is
// asked, because only then the day before and the day after it are both there.
import { clock } from "day-rules";
import type { Day } from "day-rules";
// The rules' own way of naming a thing. `day-rules` does not hand these two out yet.
import { doThing, nameThing, without } from "../../../packages/day-rules/src/words";

export type IfNo = { thing: string; says: string }[];

export function ifNo(before: Day, after: Day, to: string, about: string[]): IfNo {
  const person = after.people.find(({ key }) => key === to);
  return after.things.filter(({ key, state }) => state === "on" && about.includes(key)).map((now) => {
    const name = person?.name ?? "They", was = before.things.find(({ key }) => key === now.key);
    const thing = { title: without(now.title, name) };
    const spot = !was || (was.doer !== to && now.doer === to) ? null
      : was.where !== now.where ? (now.place === "home" ? "at home" : now.place === "online" ? "online" : `at ${now.where}`)
      : was.start !== now.start ? `at ${clock(now.start)}` : null;
    // A business is asked about a time or a place, and it has only the one thing with you.
    if (person?.role === "desk") return { thing: now.key, says: `${name} ${spot ? `can't do it ${spot}` : "said no"}.` };
    const act = doThing(thing);
    if (act) return { thing: now.key, says: `${name} can't ${[act, spot].filter(Boolean).join(" ")}.` };
    return { thing: now.key, says: spot ? `${name} can't do ${nameThing(thing)} ${spot}.` : `${name} said no to ${nameThing(thing)}.` };
  });
}

/** What the next letters say instead. Who said no is nobody else's business. */
export const FELL_THROUGH = "One of your plans fell through.";
const TO_OTHERS = "One of my plans fell through.", TO_THEM = "Thank you for telling me.";
export const kindly = (text: string, saidNo: boolean) => (saidNo ? text.replace(TO_OTHERS, TO_THEM) : text);
