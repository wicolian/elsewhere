import type { Minute, Thing } from "./types.ts";
import { isLift, nameThing } from "./words.ts";

const FLEET = "(?:trains|flights|planes|ferries|coaches|buses)";
/** One cancelled train has a next one. A strike or a closed airport has none today. */
const NONE_TODAY = new RegExp(
  `\\bstrik(?:es?|ing)\\b|\\bgrounded\\b|\\b(?:no|all|any|every|the) (?:more )?${FLEET}\\b|\\b${FLEET} (?:are|have been|were)\\b|\\b(?:airport|airspace|station|line|tracks?)\\b.*\\b(?:closed|shut|down|blocked|evacuated)\\b|\\bnothing (?:runs|flies|leaves)\\b`,
  "i",
);
export const isNoneToday = (why: string) => NONE_TODAY.test(why);

/** Your flight is cancelled, and there are more flights. Nobody gets on the train of the friend they pick up. */
export const canRebook = (thing: Thing) =>
  thing.stuck !== null &&
  !isNoneToday(thing.stuck) &&
  (thing.place === "airport" || thing.place === "station") &&
  !isLift(thing.title);

/** How long it takes until the next one leaves. `least` is the first that a lever takes, `usual` is what a plan counts on. */
const GAPS = { airport: { least: 60, usual: 150 }, station: { least: 30, usual: 60 } };
export const nextOne = (thing: Thing): { least: Minute; usual: Minute } => {
  const gap = thing.place === "airport" ? GAPS.airport : GAPS.station;
  return { least: thing.start + gap.least, usual: thing.start + gap.usual };
};

/** Is `now` a later flight than the one that was cancelled? You still have to find it. */
export const isLaterOne = (was: Thing, now: Thing) =>
  canRebook(was) &&
  now.state === "on" &&
  now.stuck === null &&
  now.where === was.where &&
  now.start !== was.start;

const VEHICLE = /\b(flight|train|bus|coach|ferry)\b/i;
const vehicle = ({ title, place }: Thing) =>
  VEHICLE.exec(title)?.[1]!.toLowerCase() ?? (place === "airport" ? "flight" : "train");
/** "A later flight to Berlin" */
export const laterOne = (thing: Thing): string => {
  const name = nameThing(thing).replace(/^(?:the|my|your|our) /i, "");
  return `a later ${VEHICLE.test(name) && !/^\w+ing /.test(name) ? name : vehicle(thing)}`;
};
export const whoRunsIt = (thing: Thing) =>
  vehicle(thing) === "flight" ? "the airline" : `the ${vehicle(thing)} company`;
