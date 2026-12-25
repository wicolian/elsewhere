// What the server says, in the shapes the screens know. The version that runs in the browser makes the same ones itself.
import type { api } from "../../convex/_generated/api";
import { HELD } from "./held";
import type { DayState, Letter, Plan } from "./types";

type Seen = typeof api.days.view._returnType;
type Work = typeof api.ask.view._returnType;
type Agent = Work["agents"][number];

export const stateFrom = (id: string, seen: Seen): DayState => ({
  id,
  day: seen.day,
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

function letterFrom({ token, state, about, at, ...letter }: Seen["letters"][number]): Letter[] {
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
  doing,
  rank,
  ...result
}: Agent): Omit<Plan, "earlier"> => ({
  ...{ key, name, says, world, rank, changes: result.changes as Plan["changes"], problems: result.problems },
  doing: state === "working" ? doing : null,
  shape: state === "done" ? result.shape : null,
  failed: state === "failed",
  by: mode === "rules" ? "rules" : fixedByRules ? "helped" : "ai",
  unkept: result.unkept,
  letters: result.letters.map((letter) => ({ ...HELD, ...letter })),
});
