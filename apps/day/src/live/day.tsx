import { useConvex, useQuery } from "convex/react";
import { useQuery as useQueryHere, World } from "convex-elsewhere/react";
import { ConvexError } from "convex/values";
import type { Day } from "day-rules";
import { useEffect, useMemo } from "react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { reached } from "../site/count";
import { asked, ready } from "../site/watch";
import type { Brought } from "./calendar";
import { useMinute } from "./clock";
import { at, plansFrom, stateFrom } from "./fromServer";
import { useOwning } from "./owning";
import { attempt, orTell, type Tell } from "./problem";
import type { DayApp, DayState, Letter, Plan, Talk } from "./types";
import { visitor } from "./visitor";

type Options = {
  /** null while the day is being made */
  id: Id<"days"> | null;
  /** what to show until the day is there, and until its words are read */
  meanwhile?: DayState;
  share?: string | null;
  restart(): void;
  /** back to the words this day was made of */
  rephrase: (() => void) | null;
  /** the words it was made of */
  said?: string | null;
  /** what came along, when this day has just come out of a calendar */
  brought: Brought | null;
  /** something the person asked for was refused */
  tell: Tell;
};

/** The same app as `useLocalDay`, on Convex: shared, live, with agents at work in eight copies. */
export function useLiveDay({
  id,
  meanwhile,
  share,
  restart,
  rephrase,
  said = null,
  brought,
  tell,
}: Options): DayApp {
  const convex = useConvex();
  const who = useMemo(() => ({ visitor: visitor(), ...(share ? { share } : {}) }), [share]);
  const mine = id ? { day: id, ...who } : "skip";
  const seen = useQuery(api.days.view, mine);
  const here = useMemo(
    () => (id ? () => convex.mutation(api.days.here, { day: id, ...who }) : null),
    [convex, id, who],
  );
  const minute = useMinute(here, seen?.midnight);
  const owning = useOwning({
    day: id && seen?.owner && !seen.sample ? id : null,
    byMail: seen?.byMail ?? false,
    ...{ rephrase, said, restart, brought, tell },
  });
  const { ask, plans, worldOf } = usePlans(mine, who);
  const talk = useTalk(worldOf, who);
  const hears = useQuery(api.voice.on) ?? false;

  const state = useMemo(() => {
    const isEmptyYet = seen?.reading && !seen.day.things.length;
    return seen && id && !(meanwhile && isEmptyYet) ? stateFrom(id, seen, minute) : meanwhile;
  }, [seen, id, meanwhile, minute]);

  /** Do something to this day, once it is there. */
  const act = async (doing: (day: { day: Id<"days"> } & typeof who) => Promise<unknown>) =>
    !!id && (await orTell(tell, () => doing({ day: id, ...who })));
  const tokenOf = ({ id: letter }: Letter) => seen?.letters.find((one) => one.id === letter)?.token;
  return {
    ...{ state, owning, plans, restart, hears, talk },
    usePlanDay: useDayHere,
    useClashes(plan) {
      const world = worldOf(plan);
      return useQueryHere(api.ask.review, world && ask ? { world, ...who } : "skip")?.clashes ?? [];
    },
    shock(shock) {
      reached("broke a day", { shock });
      act((day) => convex.mutation(api.shocks.sample, { ...day, shock }));
    },
    tell(text, answers) {
      reached("broke a day");
      return act((day) =>
        convex.mutation(api.shocks.tell, { ...day, text, ...(answers ? { answers } : {}) }),
      );
    },
    add: (text) => act((day) => convex.mutation(api.words.read.intoDay, { ...day, text })),
    answer: (question, answer) =>
      act((day) => convex.mutation(api.words.read.answer, { ...day, question, answer })),
    takeBack: (wish) => act((day) => convex.mutation(api.days.takeBack, { ...day, wish })),
    giveUp: (thing) => act((day) => convex.mutation(api.days.giveUp, { ...day, thing })),
    goLate: (thing) => act((day) => convex.mutation(api.days.goLate, { ...day, thing })),
    letHelp: (thing, helper) =>
      act((day) => convex.mutation(api.days.letHelp, { ...day, thing, who: helper })),
    bringFriend: () => act((day) => convex.mutation(api.days.bringFriend, day)),
    solve() {
      if (id) {
        asked();
        reached("asked for eight");
      }
      return act((day) => convex.mutation(api.ask.start, day));
    },
    async open(plan) {
      const world = worldOf(plan);
      // Its copy is gone as soon as its planner begins another one.
      return !!world && (await convex.mutation(api.ask.open, { world, ...who }).catch(() => false));
    },
    async keep(plan, settle) {
      const world = worldOf(plan);
      if (!world) return false;
      let kept = false;
      await orTell(tell, async () => {
        kept = (await convex.mutation(api.ask.keep, { world, ...who, ...(settle ? { settle } : {}) })).ok;
      });
      if (kept) reached("kept a plan", { plan });
      return kept;
    },
    pull(plan, name, args) {
      if (plan) reached("changed a plan", { plan, lever: name });
      return attempt(async () => {
        const lever = api.levers[name as keyof typeof api.levers];
        const world = worldOf(plan);
        await convex.mutation(lever, { day: id, ...who, ...(world ? { world } : {}), ...args } as never);
      });
    },
    async write(plan, to, text) {
      const world = worldOf(plan);
      if (!world || !id) return "This plan is no longer open.";
      return attempt(() => convex.mutation(api.letters.write, { day: id, ...who, to, text, world } as never));
    },
    told: ({ who: person, thing }, done) =>
      act((day) => convex.mutation(api.days.told, { ...day, who: person, thing, done })),
    async answerFor(letter, answer, note, cant) {
      const token = tokenOf(letter);
      if (!token) return;
      reached("answered a message", { answer, on: "their phone, here" });
      await orTell(tell, () =>
        convex.mutation(api.replies.answer, {
          ...{ token, answer },
          ...(note ? { note } : {}),
          ...(cant ? { cant } : {}),
        }),
      );
    },
    holdOn(letter) {
      const token = tokenOf(letter);
      // Without more time they still have the seconds that are left.
      if (token) void convex.mutation(api.replies.open, { token }).catch(() => {});
    },
  };

  /** The day as it is where this is asked: for real, or in the copy around it. */
  function useDayHere(): Day | undefined {
    const day = useQueryHere(api.days.view, mine)?.day;
    return useMemo(() => day && at(minute, day), [day, minute]);
  }
}

/** The eight of this day, live while they work. Each is made in a world of its own. */
function usePlans(mine: { day: Id<"days"> } | "skip", who: { visitor: string; share?: string }) {
  const ask = useQuery(api.ask.current, mine);
  const work = useQuery(api.ask.view, ask ? { ask, ...who } : "skip");
  const plans = useMemo(() => (ask && work?.agents.length ? plansFrom(work) : null), [ask, work]);
  const isReady = plans?.every(({ doing }) => doing === null) ?? false;
  useEffect(() => {
    if (!isReady) return;
    ready();
    reached("saw eight");
  }, [isReady]);
  const worldOf = (plan: string | null) => work?.agents.find(({ key }) => key === plan)?.world;
  return { ask, plans, worldOf };
}

/** Talking to one of the eight about its own copy. */
function useTalk(
  worldOf: (plan: string) => string | undefined,
  who: { visitor: string; share?: string },
): Talk | null {
  const convex = useConvex();
  const here = useQuery(api.talk.desk.on);
  if (!here?.answers) return null;
  const at = (plan: string) => {
    const world = worldOf(plan);
    if (!world) throw new ConvexError("This plan is no longer open.");
    return { world, ...who };
  };
  return {
    async say(plan, text) {
      reached("talked to a planner", { plan });
      return await convex.action(api.talk.answer.say, { ...at(plan), text });
    },
    take: async (plan, { pulls }) => await convex.mutation(api.talk.desk.take, { ...at(plan), pulls }),
    undo: (plan) => attempt(async () => convex.mutation(api.talk.desk.undo, at(plan))),
    aloud: here.speaks
      ? async (plan, what, other) => await convex.action(api.talk.speak.aloud, { ...at(plan), what, other })
      : null,
  };
}

/** Everything inside is about one plan's copy of the day. */
export function InCopy({ plan, children }: { plan: Plan; children: React.ReactNode }) {
  return plan.world ? <World id={plan.world}>{children}</World> : children;
}
