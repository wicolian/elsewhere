"use node";
// The eight on a day that somebody typed. Each believes in something else, thinks of one way out, and hears from a clock what is
// wrong with it. Their steps go into their own copy as levers, like everybody's. Then somebody who made none of the eight looks
// at all of them, and whoever has a way that nobody should be told takes the best one instead.
import {
  chosenFrom,
  eased,
  HOW_TO_CHOOSE,
  howToPlan,
  ONCE_MORE,
  sideBySide,
  TEMPERS,
  toldAgain,
  wayOf,
} from "day-rules";
import type { WayOut } from "day-rules";
import { internal } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import type { ActionCtx } from "../_generated/server";
import type { Pull } from "../crew";
import { CHOOSE_MS, DOLLAR, SPEND_PER_RUN, TOKENS_PER_WAY, WAY_MS } from "../limits";
import type { Model } from "../think";
import type { Piece } from "../trace";
import { askAFriend } from "../words/friend";
import type { Brief, Job } from "./planner";

type Thought = { job: Job; way: WayOut | null; spent: number };

/** The agents in the order in which somebody sensible would tell their ways, the best first. */
export async function askTheFriends(
  ctx: ActionCtx,
  { day, jobs }: Brief,
  model: Model,
  its: Piece,
): Promise<Id<"agents">[]> {
  const told = JSON.stringify(toldAgain(day)),
    ideas = day.friend?.plans ?? [];
  const pullIn = ({ agent, lease }: Job, { steps }: WayOut, isAfresh = false) =>
    ctx.runMutation(internal.crew.tryLevers, {
      ...{ agent, lease, isAfresh },
      pulls: steps.map((args): Pull => ({ name: "change", args })),
    });
  const think = async (job: Job): Promise<Thought> => {
    const temper = TEMPERS.find(({ key }) => key === job.temper)!,
      until = Date.now() + WAY_MS;
    const yours = ideas[TEMPERS.indexOf(temper) % Math.max(ideas.length, 1)];
    let spent = 0,
      way: WayOut | null = null;
    const ask = async (more: string[]) => {
      const answer = await askAFriend(model, {
        ...{ id: `day-${job.agent}`, instructions: howToPlan(temper), tokens: TOKENS_PER_WAY, until },
        told: [told, ...(yours ? [JSON.stringify({ yours: yours.says })] : []), ...more].join("\n\n"),
      });
      spent += answer.spent;
      return { ...answer, way: wayOf(day, answer.written) };
    };
    try {
      const first = await ask([]);
      way = first.way;
      if (!way || way.wrong.length) {
        const wrong = way?.wrong.join("\n") ?? "There were no steps in it.",
          again = (await ask([ONCE_MORE, first.written, wrong])).way;
        if (again && (!way || again.wrong.length <= way.wrong.length)) way = again;
      }
    } catch (error) {
      // The kind of error and nothing else: the message may quote the day.
      console.warn(`A friend has no idea: ${error instanceof Error ? error.name : "unknown error"}`);
    }
    if (way) await pullIn(job, (way = eased(day, way)));
    return { job, way, spent };
  };
  const facts = { "gen_ai.request.model": model.modelId };
  const all = await its.piece(
    { name: "eight friends think", op: "gen_ai.invoke_agent", facts },
    async (piece) => {
      const thoughts = await Promise.all(jobs.map(think));
      // How many, and what it cost. What they thought of stays here.
      piece.note({
        "day.friends": thoughts.length,
        "day.friends.with_a_way": thoughts.filter(({ way }) => way).length,
        "day.friends.dollars": thoughts.reduce((sum, { spent }) => sum + spent, 0) / DOLLAR,
      });
      return thoughts;
    },
  );
  const made = all.flatMap(({ job, way }) => (way ? [{ job, way }] : []));
  const chosen = await its.piece(
    { name: "which would you tell a friend?", op: "gen_ai.invoke_agent", facts },
    () => choose(model, told, made),
  );
  const [first] = chosen.best;
  if (first !== undefined) {
    // Nobody has one without a fault: the best one is told all the same, with what it leaves open.
    const isLast = made.every(({ way }) => way.wrong.length),
      best = isLast ? eased(day, made[first]!.way, true) : made[first]!.way;
    const again = isLast ? [first, ...chosen.bad] : chosen.bad;
    await Promise.all(again.map((at) => pullIn(made[at]!.job, best, true)));
  }
  await Promise.all(
    all.map(({ job: { agent, lease }, spent }) =>
      ctx.runMutation(internal.crew.thought, {
        ...{ agent, lease, by: model.name, asIs: true },
        spent: Math.min(spent, SPEND_PER_RUN),
      }),
    ),
  );
  return [...chosen.best, ...chosen.bad].map((at) => made[at]!.job.agent);
}

/** Without an answer the clock says who is first: whoever leaves the least wrong. */
async function choose(model: Model, told: string, made: { way: WayOut }[]) {
  const plainly = {
    best: made
      .map(({ way }, at) => ({ at, wrong: way.wrong.length + (way.open ? 1 : 0) }))
      .sort((a, b) => a.wrong - b.wrong)
      .map(({ at }) => at),
    bad: [] as number[],
  };
  if (made.length < 2) return plainly;
  try {
    const { written } = await askAFriend(model, {
      ...{ id: "choose", instructions: HOW_TO_CHOOSE, tokens: TOKENS_PER_WAY, until: Date.now() + CHOOSE_MS },
      told: `${told}\n\nThe ways out:\n${JSON.stringify(sideBySide(made.map(({ way }) => way)))}`,
    });
    const chosen = chosenFrom(written, made.length);
    // They would tell one that a clock finds fault with, although there is one without a fault.
    if (
      !chosen ||
      chosen.best.every((at) => made[at]!.way.wrong.length) !== made.every(({ way }) => way.wrong.length)
    )
      return plainly;
    const rest = plainly.best.filter((at) => !chosen.best.includes(at) && !chosen.bad.includes(at)),
      // Between two that they would tell, one that the clock finds a fault with goes last. What a way admits itself is no fault: the
      // honest one said what it costs, and the one that leaves a dying father at 9:40 did not.
      leaves = (at: number) => +!!made[at]!.way.wrong.length;
    return {
      best: [...chosen.best, ...rest].toSorted((a, b) => leaves(a) - leaves(b)),
      bad: chosen.bad,
    };
  } catch {
    return plainly;
  }
}
