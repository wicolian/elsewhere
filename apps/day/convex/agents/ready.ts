// Leo has a fever: that is the day most people see first. Looking at every way it can go takes a server that has just woken up
// three seconds, and the eight answers that come in meanwhile wait for that. So it is done before anybody is here. Only the
// made-up day is ever kept like this. A day of your own lives as long as the work on it.
import { applyShock, canBeOutdone, plan, promise, SAMPLES, TEMPERS } from "day-rules";
import type { Day } from "day-rules";

const WHO = "parent",
  WHAT = "fever";
/** They open the day, and look around before they ask. The clock of the day goes on, and one minute later it is another day. */
const MINUTES = 4;

/** The day as everybody gets it, with the bad news in it. */
function broken(late: number): Day {
  const sample = SAMPLES.find(({ key }) => key === WHO)!,
    shock = sample.shocks.find(({ key }) => key === WHAT)!;
  return applyShock({ ...sample.day, minute: sample.day.minute + late }, shock);
}

/** What comes after the thinking needs all of this. The rules keep what they find with the day. */
export function lookAt(day: Day): Day {
  for (const { key } of TEMPERS) {
    const { day: made } = plan(day, key);
    promise(key, day, made);
    canBeOutdone(day, { key, day: made });
  }
  return day;
}

const ready: Day[] = [];
export const readyDays = (): readonly Day[] => ready;
/** Once for each of those minutes. After that one more look now and then: code that nobody uses gets slow again. */
export function getReady(): void {
  if (ready.length) return void lookAt(broken(0));
  for (let late = 0; late < MINUTES; late++) ready.push(lookAt(broken(late)));
}
