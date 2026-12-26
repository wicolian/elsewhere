// What the server says, in the shapes the screens know. The version that runs in the browser makes the same ones itself.
import type { Day } from "day-rules";
import type { api } from "../../convex/_generated/api";
import { HELD } from "./held";
import type { DayState, Letter, Plan } from "./types";

type Seen = typeof api.days.view._returnType;
type Work = typeof api.ask.view._returnType;
type Agent = Work["agents"][number];

/** The day at this minute. Null: the clock is not known yet, and the minute of the answer has to do. */
export const at = (minute: number | null, day: Day): Day =>
  minute === null || minute === day.minute ? day : { ...day, minute };

export const stateFrom = (id: string, seen: Seen, minute: number | null): DayState => ({
  id,
  day: at(minute, seen.day),
  midnight: seen.sample ? null : seen.midnight,
  mine: seen.owner,
  sample: seen.sample && { ...seen.sample, shocks: seen.troubles },
  letters: seen.letters.flatMap(letterFrom),
  reading: seen.reading,
  unsure: seen.unsure,
  questions: seen.questions,
  choice: seen.choice,
  shared: seen.shared,
  from: seen.from,
  yours: seen.yours,
});

function letterFrom({ token, state, at, ...letter }: Seen["letters"][number]): Letter[] {
  if (state === "replaced" || state === "unneeded") return [];
  const link = token && `${location.origin}/r/${token}`;
  return [{ ...letter, link, state: state === "sending" ? "sent" : state }];
}

export const plansFrom = ({ agents, earlier }: Work): Plan[] =>
  agents.map((agent) => ({ ...planFrom(agent), earlier: agent.mode === "replay" ? earlier : null }));

const planFrom = ({
  key,
  name,
  says,
  world,
  state,
  mode,
  fixedByRules,
  mind,
  doing,
  rank,
  isFirst,
  begun,
  ...result
}: Agent): Omit<Plan, "earlier"> => ({
  ...{
    key,
    name,
    says,
    world,
    rank,
    isFirst,
    changes: result.changes as Plan["changes"],
    problems: result.problems,
  },
  doing: state === "working" ? doing : null,
  shape: state === "done" ? result.shape : null,
  failed: state === "failed",
  by: mode === "rules" ? (begun ? "helped" : "rules") : mode === "replay" && fixedByRules ? "helped" : "ai",
  mind,
  unkept: result.unkept,
  unsolved: result.unsolved,
  untrue: state === "done" ? result.untrue : null,
  letters: result.letters.map((letter) => ({ ...HELD, ...letter })),
});
