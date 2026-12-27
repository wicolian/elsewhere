import { read } from "../read/read.ts";
import type { Day } from "../types.ts";
import { amiss } from "./amiss.ts";
import { tidied } from "./tidied.ts";
import { minuteIn, written } from "./told.ts";
import type { Told, ToldThing } from "./told.ts";

const MORNING = 6 * 60,
  HOUR = /\b\d{1,2}(?:[:.]\d{2})?\b/g;

/**
 * "Work 9 to 5. I have to work late, until 7." A reader likes to write down work until 7, and then once more that it goes on
 * until 7. A thing is on the day at the time that was planned, or nobody can see what changed. The hours stand in the words, so
 * they are put back from there, and nobody has to be asked again. Only when less is wrong after it.
 */
export function asPlanned(day: Day, text: string, given: Told, isTrouble: boolean): Told {
  let best = isTrouble ? given : tidied(text, given),
    wrong = amiss(day, text, best, isTrouble);
  for (const { wrong: what, about } of wrong) {
    if (what !== "hour" || typeof about !== "string") continue;
    const [planned, ...more] = read(about, { minute: day.minute < 0 ? MORNING : day.minute }).day.things;
    if (!planned || more.length) continue;
    const isIt = (thing: ToldThing) =>
      thing.title.toLowerCase() === planned.title.toLowerCase() && isThereAlready(best, thing);
    const next = {
      ...best,
      things: best.things.map((thing) =>
        isIt(thing)
          ? {
              ...thing,
              said: about,
              start: written(planned.start),
              end: (about.match(HOUR) ?? []).length > 1 ? written(planned.end) : null,
            }
          : thing,
      ),
    };
    const left = amiss(day, text, next, isTrouble);
    if (left.length < wrong.length) [best, wrong] = [next, left];
  }
  return best;
}

/** The news moves it to where it is. */
const isThereAlready = ({ news }: Told, { key, start, end }: ToldThing) =>
  news.some(({ what, things, from, until }) => {
    if (what !== "newTime" || !things?.includes(key)) return false;
    const isSame = (a?: string | null, b?: string | null) => minuteIn(a) === minuteIn(b);
    return (until ? isSame(until, end) : !!from) && (!from || isSame(from, start));
  });
