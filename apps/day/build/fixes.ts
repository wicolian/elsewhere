import { TEMPERS } from "day-rules";
import { still } from "../src/live/still.ts";

/** What each planner does with the sample day, worked out once here by the rules, so no visitor's phone has to. */
export function fixes() {
  const all = TEMPERS.map(({ key, name }) => {
    const { fixed, changes } = still("parent", "fever", key);
    // Who looks after a child has no building of its own, so nobody would see that change in the picture.
    const isSeen = (thing: string) => fixed.things.some((one) => one.key === thing && !one.light);
    return { key, name, day: fixed, changes: changes.filter(({ thing }) => isSeen(thing)) };
  });
  const times = (says: string) =>
    all.filter(({ changes }) => changes.some((one) => one.says === says)).length;
  const said = new Set<string>();
  return all.map(({ key, name, day, changes }) => {
    // Eight good plans have a lot in common. What the fewest others do says who this one is.
    const news = changes.filter(({ says }) => !said.has(says));
    const own = (news.length ? news : changes).reduce((best, one) =>
      times(one.says) < times(best.says) ? one : best,
    );
    said.add(own.says);
    return { key, name, day, says: own.says, at: day.things.find((one) => one.key === own.thing)!.start };
  });
}
