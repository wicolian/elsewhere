import { useMutation, useConvex, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import { useQuery as useQueryHere, World } from "convex-elsewhere/react";
import type { Day } from "day-rules";
import { useMemo } from "react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import type { DayApp, DayState, Letter, Plan } from "./types";
import { visitor } from "./visitor";

/** What went wrong, in a sentence for a person. The server's own refusals already are one. */
export const sentence = (error: unknown) =>
  error instanceof ConvexError && typeof error.data === "string"
    ? error.data
    : "That did not work. Check your connection and try again.";

type Options = {
  /** null while the day is being made */
  id: Id<"days"> | null;
  /** what to show until the day is there, and until its words are read */
  meanwhile?: DayState;
  share?: string | null;
  restart(): void;
  /** back to the words this day was made of */
  rephrase: (() => void) | null;
  /** something the person asked for was refused */
  tell(problem: string): void;
};

/** The same app as `useLocalDay`, on Convex: shared, live, with agents at work in eight copies. */
export function useLiveDay({ id, meanwhile, share, restart, rephrase, tell }: Options): DayApp {
  const convex = useConvex();
  const who = useMemo(() => ({ visitor: visitor(), ...(share ? { share } : {}) }), [share]);
  const mine = id ? { day: id, ...who } : "skip";
  const seen = useQuery(api.days.view, mine);
  const ask = useQuery(api.ask.current, mine);
  const work = useQuery(api.ask.view, ask ? { ask, ...who } : "skip");
  const start = useMutation(api.ask.start);

  const state = useMemo<DayState | undefined>(
    () =>
      seen && id && !(meanwhile && seen.reading && !seen.day.things.length)
        ? {
            id,
            day: seen.day,
            mine: seen.owner,
            sample: seen.sample && { ...seen.sample, shocks: seen.troubles },
            letters: seen.letters.flatMap(shown),
            reading: seen.reading,
            unsure: seen.unsure,
            shared: seen.shared,
          }
        : meanwhile,
    [seen, id, meanwhile],
  );
  const plans = useMemo(() => (ask && work?.agents.length ? work.agents.map(planFrom) : null), [ask, work]);
  const worldOf = (plan: string) => work?.agents.find((agent) => agent.key === plan)?.world;

  /** Do it, and if the answer is no, say why. */
  const attempt = async (act: () => Promise<unknown>): Promise<string | null> => {
    try {
      await act();
      return null;
    } catch (error) {
      return sentence(error);
    }
  };
  const orTell = async (act: () => Promise<unknown>) => {
    const problem = await attempt(act);
    if (problem) tell(problem);
  };

  return {
    state,
    owning:
      id && seen?.owner && !seen.sample
        ? {
            rephrase,
            async share(on) {
              let link: string | null = null;
              await orTell(async () => {
                link = await convex.mutation(api.days.share, { day: id, on, ...who });
              });
              return link && `${location.origin}/day/${id}?share=${link}`;
            },
            async forget() {
              await orTell(() => convex.mutation(api.days.forget, { day: id, ...who }));
              restart();
            },
          }
        : null,
    plans,
    usePlanDay: useDayHere,
    useClashes(plan) {
      const world = plan ? worldOf(plan) : undefined;
      return useQueryHere(api.ask.review, world && ask ? { world, ...who } : "skip")?.clashes ?? [];
    },
    shock: (shock) =>
      void (id && orTell(() => convex.mutation(api.shocks.sample, { day: id, shock, ...who }))),
    tell: (text) => void (id && orTell(() => convex.mutation(api.shocks.tell, { day: id, text, ...who }))),
    solve: () => void (id && orTell(() => start({ day: id, ...who }))),
    stop: () => void (ask && orTell(() => convex.mutation(api.ask.stop, { ask, ...who }))),
    async keep(plan, settle) {
      const world = worldOf(plan);
      if (!world) return false;
      let kept = false;
      await orTell(async () => {
        kept = (await convex.mutation(api.ask.keep, { world, ...who, ...(settle ? { settle } : {}) })).ok;
      });
      return kept;
    },
    pull: (plan, name, args) =>
      attempt(async () => {
        const lever = api.levers[name as keyof typeof api.levers];
        const world = plan ? worldOf(plan) : undefined;
        await convex.mutation(lever, { day: id, ...who, ...(world ? { world } : {}), ...args } as never);
      }),
    write: (plan, to, text) =>
      void (
        id &&
        orTell(() =>
          convex.mutation(api.letters.write, { day: id, to, text, ...who, world: worldOf(plan) } as never),
        )
      ),
    restart,
  };

  /** The day as it is where this is asked: for real, or in the copy around it. */
  function useDayHere(): Day | undefined {
    return useQueryHere(api.days.view, mine)?.day;
  }
}

type Seen = typeof api.days.view._returnType;
type Agent = (typeof api.ask.view._returnType)["agents"][number];

function shown({ to, asks, text, state, note, token, reach }: Seen["letters"][number]): Letter[] {
  if (state === "replaced" || state === "unneeded") return [];
  return [
    {
      ...{ to, asks, text, note, reach, link: token && `${location.origin}/r/${token}` },
      state: state === "sending" ? "sent" : state,
    },
  ];
}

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
}: Agent): Plan => ({
  ...{ key, name, says, world, rank, changes: result.changes as Plan["changes"], problems: result.problems },
  doing: state === "working" ? doing : null,
  failed: state === "failed",
  by: mode === "rules" ? "rules" : fixedByRules ? "helped" : "ai",
  letters: result.letters.map((letter) => ({
    ...letter,
    state: "held",
    note: null,
    link: null,
    reach: null,
  })),
});

/** Everything inside is about one plan's copy of the day. */
export function InCopy({ plan, children }: { plan: Plan; children: React.ReactNode }) {
  return plan.world ? <World id={plan.world}>{children}</World> : children;
}
