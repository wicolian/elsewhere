import { useAction, useConvex, useMutation, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import { useQuery as useQueryHere, World } from "convex-elsewhere/react";
import type { Day } from "day-rules";
import { useEffect, useMemo, useState } from "react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { asked, ready } from "../site/watch";
import { useBring, useService, type Brought } from "./calendar";
import { HELD } from "./held";
import type { DayApp, DayState, Letter, OwnCalendar, OwnMail, OwnPhone, Plan } from "./types";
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
  /** what came along, when this day has just come out of a calendar */
  brought: Brought | null;
  /** something the person asked for was refused */
  tell(problem: string): void;
};

/** The same app as `useLocalDay`, on Convex: shared, live, with agents at work in eight copies. */
export function useLiveDay({ id, meanwhile, share, restart, rephrase, brought, tell }: Options): DayApp {
  const convex = useConvex();
  const who = useMemo(() => ({ visitor: visitor(), ...(share ? { share } : {}) }), [share]);
  const mine = id ? { day: id, ...who } : "skip";
  const seen = useQuery(api.days.view, mine);
  const ask = useQuery(api.ask.current, mine);
  const work = useQuery(api.ask.view, ask ? { ask, ...who } : "skip");
  const start = useMutation(api.ask.start);
  const own = id && seen?.owner && !seen.sample ? id : null;
  const calendar = useOwnCalendar(own, brought, tell);
  const mail = useOwnMail(own, seen?.byMail ?? false, tell);
  const phone = useOwnPhone(own, tell);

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
            from: seen.from,
            yours: seen.yours,
          }
        : meanwhile,
    [seen, id, meanwhile],
  );
  const plans = useMemo(() => (ask && work?.agents.length ? work.agents.map(planFrom) : null), [ask, work]);
  const isReady = plans?.every(({ doing }) => doing === null) ?? false;
  useEffect(() => {
    if (isReady) ready();
  }, [isReady]);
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
    owning: own
      ? {
          ...{ rephrase, calendar, mail, phone },
          async share(on) {
            let link: string | null = null;
            await orTell(async () => {
              link = await convex.mutation(api.days.share, { day: own, on, ...who });
            });
            return link && `${location.origin}/day/${own}?share=${link}`;
          },
          async forget() {
            await orTell(() => convex.mutation(api.days.forget, { day: own, ...who }));
            restart();
          },
          sign: (name) => orTell(() => convex.mutation(api.days.sign, { day: own, name, ...who })),
          passOn({ id: letter }) {
            if (letter) void orTell(() => convex.mutation(api.letters.passOn, { letter, ...who }));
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
    solve() {
      if (!id) return;
      asked();
      void orTell(() => start({ day: id, ...who }));
    },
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
    told: ({ who: person, thing }, done) =>
      void (
        id && orTell(() => convex.mutation(api.days.told, { day: id, ...who, who: person, thing, done }))
      ),
    restart,
  };

  /** The day as it is where this is asked: for real, or in the copy around it. */
  function useDayHere(): Day | undefined {
    return useQueryHere(api.days.view, mine)?.day;
  }
}

type Tell = Options["tell"];

/** The calendar this day came from. It hears of nothing until its owner says so. */
function useOwnCalendar(day: Id<"days"> | null, first: Brought | null, tell: Tell): OwnCalendar | null {
  const { connected } = useService("calendar");
  const due = useQuery(api.calendar.due, day && connected ? { day } : "skip");
  const write = useAction(api.calendar.write);
  const putBack = useAction(api.calendar.putBack);
  const bring = useBring();
  const [brought, setBrought] = useState(first);
  if (!day || !due) return null;
  const orElse = async <T,>(act: () => Promise<T>, otherwise: T) => {
    try {
      return await act();
    } catch (error) {
      tell(sentence(error));
      return otherwise;
    }
  };
  return {
    ...{ due, brought },
    write: () => orElse(async () => (await write({ day })).left, []),
    putBack: () => orElse(async () => (await putBack({ day })).left, []),
    again: () => orElse(async () => setBrought(await bring({ day })), undefined),
  };
}

/** Your own mailbox, for the messages of the plan you keep. */
function useOwnMail(day: Id<"days"> | null, on: boolean, tell: Tell): OwnMail | null {
  const { possible, connected = false } = useService("mail");
  const set = useMutation(api.letters.byMail);
  if (!day || !possible) return null;
  return { connected, on, set: (on) => void set({ day, on }).catch((error) => tell(sentence(error))) };
}

/** The phone this day can be texted from. */
function useOwnPhone(id: Id<"days"> | null, tell: Tell): OwnPhone | null {
  const apps = useQuery(api.texting.on);
  const day = id && { day: id, visitor: visitor() };
  const link = useQuery(api.texting.link, day && apps?.length ? day : "skip");
  const pair = useAction(api.texting.pair);
  const unlink = useMutation(api.texting.unlink);
  if (!day || !apps?.length || link === undefined) return null;
  return {
    apps,
    link: link && (({ channel: app, ...rest }) => ({ app, ...rest }))(link),
    pair: (app, number) => pair({ ...day, channel: app, number }).catch(sentence),
    unlink: () => void unlink(day).catch((error) => tell(sentence(error))),
  };
}

type Seen = typeof api.days.view._returnType;
type Agent = (typeof api.ask.view._returnType)["agents"][number];

function shown({ token, state, about, at, ...letter }: Seen["letters"][number]): Letter[] {
  if (state === "replaced" || state === "unneeded") return [];
  const link = token && `${location.origin}/r/${token}`;
  return [{ ...letter, link, state: state === "sending" ? "sent" : state }];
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
  shape: state === "done" ? result.shape : null,
  failed: state === "failed",
  by: mode === "rules" ? "rules" : fixedByRules ? "helped" : "ai",
  letters: result.letters.map((letter) => ({ ...HELD, ...letter })),
});

/** Everything inside is about one plan's copy of the day. */
export function InCopy({ plan, children }: { plan: Plan; children: React.ReactNode }) {
  return plan.world ? <World id={plan.world}>{children}</World> : children;
}
