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
  movedAnyway,
  ONCE_MORE,
  orderOf,
  sideBySide,
  spares,
  TEMPERS,
  toldAgain,
  wayOf,
} from "day-rules";
import type { Spare, WayOut } from "day-rules";
import { internal } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import type { ActionCtx } from "../_generated/server";
import type { Pull } from "../crew";
import { CHOOSE_MS, DOLLAR, SPARE_WAY_MS, SPEND_PER_RUN, TOKENS_PER_WAY, WAY_MS } from "../limits";
import type { Model } from "../think";
import type { Piece } from "../trace";
import { askAFriend, thoughtful } from "../words/friend";
import type { Brief, Job } from "./planner";

/** `isHeld`: a clock finds fault with it, so it is not in their copy yet. */
type Thought = { job: Job; way: WayOut | null; spent: number; isHeld?: boolean };

/** One write that a busy server turns away is tried once more, and does not take the other seven with it. */
async function isWritten(write: () => Promise<unknown>): Promise<boolean> {
  for (let go = 1; go <= 2; go++)
    try {
      await write();
      return true;
    } catch (error) {
      // The kind of error and nothing else: the message may quote the day.
      console.warn(`Not written: ${error instanceof Error ? error.name : "unknown error"}`);
    }
  return false;
}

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
  /** False when it is not in the copy: then the copy has what it had. */
  const pullIn = ({ agent, lease }: Job, { steps }: WayOut, isAfresh = false) =>
    isWritten(() =>
      ctx.runMutation(internal.crew.tryLevers, {
        ...{ agent, lease, isAfresh },
        pulls: steps.map((args): Pull => ({ name: "change", args })),
      }),
    );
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
    if (way) way = eased(day, way);
    // Two things at one hour are nothing to look at while the others still think. Most of these are not told in the end.
    const isHeld = !!way?.wrong.length;
    if (way && !isHeld && !(await pullIn(job, way))) way = null;
    return { job, way, spent, isHeld };
  };
  /** One that the clock finds fault with is no help, also not the second time. Then what they had stays. */
  const lookAgain = async (thought: Thought, spare: Spare): Promise<WayOut | null> => {
    const { job } = thought,
      temper = TEMPERS.find(({ key }) => key === job.temper)!,
      until = Date.now() + SPARE_WAY_MS;
    const ask = async (...about: string[]) => {
      const { written, spent } = await askAFriend(model, {
        ...{ id: `day-${job.agent}`, instructions: howToPlan(temper, true), tokens: TOKENS_PER_WAY, until },
        told: [alone, spare.told, ...about].join("\n\n"),
      });
      thought.spent += spent;
      const way = wayOf(day, written, true);
      return { written, way: way && { ...way, wrong: [...way.wrong, ...movedAnyway(day, spare, way)] } };
    };
    try {
      const { written, way } = await ask();
      // No steps: nobody sensible would do anything else.
      if (!way) return null;
      if (!way.wrong.length) return eased(day, way);
      const second = (await ask(ONCE_MORE, written, way.wrong.join("\n"))).way;
      return second && !second.wrong.length ? eased(day, second) : null;
    } catch (error) {
      console.warn(`No second idea: ${error instanceof Error ? error.name : "unknown error"}`);
      return null;
    }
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
  const made = all.flatMap((thought) => (thought.way ? [{ thought, way: thought.way }] : []));
  let choosing = 0;
  const chosen = await its.piece(
    { name: "which would you tell a friend?", op: "gen_ai.invoke_agent", facts },
    async () => choose(await thoughtful(model), told, made, (spent) => (choosing = spent)),
  );
  const [first] = chosen.best;
  const later = new Set<Thought>();
  if (first !== undefined) {
    // Nobody has one without a fault: the best one is told all the same, with what it leaves open.
    const isLast = made.every(({ way }) => way.wrong.length),
      best = isLast ? eased(day, made[first]!.way, true) : made[first]!.way,
      nobodys = chosen.bad.map((at) => made[at]!.way.says);
    const take = async (at: number, way: WayOut): Promise<boolean> => {
      const { thought } = made[at]!,
        isIn = await pullIn(thought.job, way, true);
      if (isIn) {
        thought.way = way;
        thought.isHeld = false;
      }
      return isIn;
    };
    const others = new Set([
      ...(isLast ? [first] : (chosen.same ?? []).flatMap(([_, ...more]) => more)),
      ...chosen.bad,
    ]);
    await Promise.all([
      ...made.flatMap(({ thought, way }, at) => (thought.isHeld && !others.has(at) ? [take(at, way)] : [])),
      ...(isLast ? [first, ...chosen.bad] : chosen.bad).map((at) => take(at, best)),
      // "Another way" in other words is no other way. They count as planners who chose the same.
      ...(isLast ? [] : (chosen.same ?? [])).flatMap(([clearest, ...more]) =>
        more.map((at) => take(at, made[clearest!]!.way)),
      ),
    ]);
    // Now it shows how many ways are left. Whoever only follows another one looks again, for the day on which that one falls
    // through. Not before the choosing: whoever chooses takes "if the neighbour can't" for a mistake, because the neighbour can.
    const again = isLast
      ? []
      : spares(
          day,
          made.map(({ thought }) => thought.way),
          nobodys,
        );
    if (again.length)
      await its.piece(
        { name: "and if that falls through?", op: "gen_ai.invoke_agent", facts },
        async (piece) => {
          const found = await Promise.all(
            again.map(async (spare) => {
              const { thought } = made[spare.at]!,
                way = await lookAgain(thought, spare);
              if (!way || !(await take(spare.at, way))) return false;
              later.add(thought);
              return true;
            }),
          );
          piece.note({
            "day.friends.asked_again": found.length,
            "day.friends.found": found.filter(Boolean).length,
          });
        },
      );
  }
  await Promise.all(
    all.map(({ job: { agent, lease }, spent }, at) =>
      isWritten(() =>
        ctx.runMutation(internal.crew.thought, {
          ...{ agent, lease, by: model.name, asIs: true },
          // What the choosing cost is put on the first one's bill. It was put aside for them all.
          spent: Math.min(spent + (at ? 0 : choosing), SPEND_PER_RUN),
        }),
      ),
    ),
  );
  const order = [...chosen.best, ...chosen.bad]
    .map((at) => made[at]!.thought)
    // Its copy is still empty.
    .filter(({ isHeld }) => !isHeld);
  return [...order.filter((one) => !later.has(one)), ...order.filter((one) => later.has(one))].map(
    ({ job }) => job.agent,
  );
}

/** Without an answer the clock says who is first. */
async function choose(model: Model, told: string, made: { way: WayOut }[], pay: (spent: number) => void) {
  const ways = made.map(({ way }) => way);
  if (ways.length < 2) return orderOf(ways);
  try {
    const { written, spent } = await askAFriend(model, {
      ...{ id: "choose", instructions: HOW_TO_CHOOSE, tokens: TOKENS_PER_WAY, until: Date.now() + CHOOSE_MS },
      told: `${told}\n\nThe ways out:\n${JSON.stringify(sideBySide(ways))}`,
    });
    pay(spent);
    return chosenOrder(written, ways);
  } catch {
    return orderOf(ways);
  }
}
