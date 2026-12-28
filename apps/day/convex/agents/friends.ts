"use node";
// The eight on a day that somebody typed. Each believes in something else, thinks of one way out, and hears from a clock what is
// wrong with it. Their steps go into their own copy as levers, like everybody's. Then somebody who made none of the eight looks
// at all of them, and whoever has a way that nobody should be told takes the best one instead.
import {
  beginningOf,
  chosenOrder,
  eased,
  HOW_TO_CHOOSE,
  howToPlan,
  ONCE_MORE,
  orderOf,
  sideBySide,
  spares,
  TEMPERS,
  toldAgain,
  wayOf,
} from "day-rules";
import type { WayOut } from "day-rules";
import { internal } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import type { ActionCtx } from "../_generated/server";
import type { Pull } from "../crew";
import { CHOOSE_MS, DOLLAR, SPARE_WAY_MS, SPEND_PER_RUN, TOKENS_PER_WAY, WAY_MS } from "../limits";
import type { Model } from "../think";
import type { Piece } from "../trace";
import { askAFriend, thoughtful } from "../words/friend";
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
    // Whoever has a way of their own does not hear of the others'.
    alone = JSON.stringify({ ...toldAgain(day), ideas: undefined }),
    ideas = day.friend?.plans ?? [];
  const pullIn = ({ agent, lease }: Job, { steps }: WayOut, isAfresh = false) =>
    ctx.runMutation(internal.crew.tryLevers, {
      ...{ agent, lease, isAfresh },
      pulls: steps.map((args): Pull => ({ name: "change", args })),
    });
  const think = async (job: Job): Promise<Thought> => {
    const temper = TEMPERS.find(({ key }) => key === job.temper)!,
      until = Date.now() + WAY_MS;
    const own = beginningOf(day, temper),
      yours = own ?? ideas[TEMPERS.indexOf(temper) % Math.max(ideas.length, 1)]?.says;
    let spent = 0,
      way: WayOut | null = null;
    const ask = async (more: string[]) => {
      const answer = await askAFriend(model, {
        ...{ id: `day-${job.agent}`, instructions: howToPlan(temper, own !== null) },
        ...{ tokens: TOKENS_PER_WAY, until },
        told: [own ? alone : told, ...(yours ? [JSON.stringify({ yours })] : []), ...more].join("\n\n"),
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
  // Most of them came to the same: then some look again, for the day on which that one falls through.
  const again = spares(
    day,
    all.map(({ way }) => way),
  );
  const ifs = new Set<Thought>();
  if (again.length)
    await its.piece(
      { name: "and if that falls through?", op: "gen_ai.invoke_agent", facts },
      async (piece) => {
        const found = await Promise.all(
          again.map(async ({ at, told: more, isIf }) => {
            const thought = all[at]!,
              { job } = thought,
              until = Date.now() + SPARE_WAY_MS;
            try {
              const { written, spent } = await askAFriend(model, {
                ...{
                  id: `day-${job.agent}`,
                  instructions: howToPlan(
                    TEMPERS.find(({ key }) => key === job.temper)!,
                    true,
                  ),
                },
                ...{ tokens: TOKENS_PER_WAY, until, told: [alone, more].join("\n\n") },
              });
              thought.spent += spent;
              const way = wayOf(day, written, true);
              // One that the clock finds fault with is no help. What it thought of before stays.
              if (!way || way.wrong.length) return false;
              const better = eased(day, way);
              await pullIn(job, better, true);
              thought.way = better;
              if (isIf) ifs.add(thought);
              return true;
            } catch (error) {
              console.warn(`No second idea: ${error instanceof Error ? error.name : "unknown error"}`);
              return false;
            }
          }),
        );
        piece.note({
          "day.friends.asked_again": found.length,
          "day.friends.found": found.filter(Boolean).length,
        });
      },
    );
  const made = all.flatMap((thought) =>
    thought.way ? [{ job: thought.job, way: thought.way, isIf: ifs.has(thought) }] : [],
  );
  let choosing = 0;
  const chosen = await its.piece(
    { name: "which would you tell a friend?", op: "gen_ai.invoke_agent", facts },
    async () => choose(await thoughtful(model), told, made, (spent) => (choosing = spent)),
  );
  const [first] = chosen.best;
  if (first !== undefined) {
    // Nobody has one without a fault: the best one is told all the same, with what it leaves open.
    const isLast = made.every(({ way }) => way.wrong.length),
      best = isLast ? eased(day, made[first]!.way, true) : made[first]!.way;
    const others = isLast ? [first, ...chosen.bad] : chosen.bad;
    await Promise.all([
      ...others.map((at) => pullIn(made[at]!.job, best, true)),
      // "Another way" in other words is no other way. They count as planners who chose the same.
      ...(isLast ? [] : (chosen.same ?? [])).flatMap(([clearest, ...more]) =>
        more.map((at) => pullIn(made[at]!.job, made[clearest!]!.way, true)),
      ),
    ]);
  }
  await Promise.all(
    all.map(({ job: { agent, lease }, spent }, at) =>
      ctx.runMutation(internal.crew.thought, {
        ...{ agent, lease, by: model.name, asIs: true },
        // What the choosing cost is put on the first one's bill. It was put aside for them all.
        spent: Math.min(spent + (at ? 0 : choosing), SPEND_PER_RUN),
      }),
    ),
  );
  return [...chosen.best, ...chosen.bad].map((at) => made[at]!.job.agent);
}

/** Without an answer the clock says who is first. */
async function choose(
  model: Model,
  told: string,
  made: { way: WayOut; isIf: boolean }[],
  pay: (spent: number) => void,
) {
  const ways = made.map(({ way }) => way),
    ifs = made.flatMap(({ isIf }, at) => (isIf ? [at] : []));
  if (ways.length < 2) return orderOf(ways);
  try {
    const { written, spent } = await askAFriend(model, {
      ...{ id: "choose", instructions: HOW_TO_CHOOSE, tokens: TOKENS_PER_WAY, until: Date.now() + CHOOSE_MS },
      told: `${told}\n\nThe ways out:\n${JSON.stringify(sideBySide(ways))}`,
    });
    pay(spent);
    return chosenOrder(written, ways, ifs);
  } catch {
    return orderOf(ways, ifs);
  }
}
