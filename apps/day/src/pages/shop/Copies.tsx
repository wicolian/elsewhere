// Three copies next to the shop, one for each agent. A customer is on the same line in all of them.
import { at } from "./at";
import { useCallback, useEffect, useMemo, useState } from "react";
import { World } from "convex-elsewhere/react";
import type { FunctionReturnType } from "convex/server";
import { api } from "../../../convex/_generated/api";
import type { Unasked } from "../../../convex/shop/asked";
import type { Finds } from "./look";
import { quoted } from "./deeds";
import { useFound } from "./found";

export type Agent = NonNullable<FunctionReturnType<typeof api.shop.runs.now>>["agents"][number];
/** What each was told besides your words, while it has done nothing yet. */
const READING: Record<string, string> = {
  Careful: "Was told to change as little as it can.",
  Plain: "Was told nothing but your words.",
  Thorough: "Was told to do the whole job.",
};
/** So many sentences fit above the list of one copy. */
const MOST = 2;
type Props = {
  agents: Agent[];
  /** What they were all told to do. */
  job: string;
  order: number[];
  open: number | null;
  onOpen: (no: number | null) => void;
  onEnter: (world: string) => void;
};

/** Once all three are done, the one with the most that nobody asked for comes first. */
export function Copies({ agents, ...rest }: Props) {
  const [weights, setWeights] = useState<Record<string, number>>({});
  const weigh = useCallback(
    (world: string, weight: number) =>
      setWeights((was) => (was[world] === weight ? was : { ...was, [world]: weight })),
    [],
  );
  const isDone = agents.every(({ state, world }) => state !== "working" && world in weights);
  // The order is made once. After that nothing moves under a finger.
  const order = useMemo(
    () =>
      isDone
        ? agents.toSorted((a, b) => weights[b.world]! - weights[a.world]!).map(({ world }) => world)
        : null,
    [isDone],
  );
  const inOrder = order ? order.flatMap((id) => agents.find(({ world }) => world === id) ?? []) : agents;
  return (
    <div className={at(isDone ? "copies done" : "copies")}>
      {inOrder.map((agent) => (
        <World key={agent.world} id={agent.world}>
          <Copy agent={agent} onWeigh={weigh} {...rest} />
        </World>
      ))}
    </div>
  );
}

type One = Omit<Props, "agents"> & { agent: Agent; onWeigh: (world: string, weight: number) => void };

function Copy({ agent, job, order, open, onOpen, onEnter, onWeigh }: One) {
  const { rows, isKnown, extra, finds, nameOf, marks: marksOf } = useFound(job);
  const isDone = agent.state !== "working" && isKnown;
  const weight = (extra?.weight ?? 0) * 100 + finds.filter(({ bad }) => bad).length;
  useEffect(() => {
    if (isDone) onWeigh(agent.world, weight);
  }, [isDone, agent.world, weight, onWeigh]);
  return (
    <section className={at(`plaster ${agent.state}`)} aria-label={`The copy of ${agent.name}`}>
      <header className={at("band")}>
        <h2>{agent.name}</h2>
        {agent.state === "working" ? (
          <p className={at("does")} aria-live="polite">
            {agent.calls.at(-1)?.says ?? READING[agent.name] ?? "Reading the list."}
          </p>
        ) : (
          <Found {...{ agent, isKnown, finds, extra }} />
        )}
        <button type="button" className={at("secondary small")} onClick={() => onEnter(agent.world)}>
          Look inside
        </button>
      </header>
      <ol>
        {order.map((no) => {
          const there = rows?.find((row) => row.no === no);
          const marks = there ? marksOf(there) : [];
          const [first, ...others] = marks;
          return (
            <li key={no} className={at(open === no ? "open" : "")}>
              {rows && !there && <span className={at("none")}>Came in later</span>}
              {first && (
                <button
                  type="button"
                  className={at(`cell ${first.kind}`)}
                  aria-label={`${nameOf(no)}: ${marks.map(({ says }) => says).join(", ")}`}
                  onClick={() => onOpen(open === no ? null : no)}
                >
                  <span className={at("long")}>
                    {[first.says, ...others.map(({ says }) => says.toLowerCase())].join(", ")}
                  </span>
                </button>
              )}
              {open === no && (
                <div className={at("told")}>
                  {marks.length ? marks.flatMap(({ more }) => more ?? []).join("\n\n") : "Left alone."}
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** What somebody should know before they keep it. The worst comes first. */
export function Found({
  agent,
  isKnown,
  finds,
  extra,
  onPoint,
}: {
  agent: Pick<Agent, "state" | "said">;
  /** The copy has been read. Before that nobody can say that it changed nothing. */
  isKnown: boolean;
  finds: Finds;
  extra?: Unasked | null;
  /** Inside a copy there is room for all of it, and a sentence shows whom it is about. */
  onPoint?: (who: number[]) => void;
}) {
  if (agent.state === "failed")
    return <p className={at("does")}>The AI did not answer. Try again in a minute.</p>;
  if (!isKnown) return <p className={at("does")}>Looking at what it changed.</p>;
  if (!finds.length && !extra?.extras.length)
    return <p className={at("does")}>Changed nothing. {agent.said && quoted(agent.said)}</p>;
  // What nobody asked for takes the room of one of them.
  const most = extra?.extras.length ? MOST - 1 : MOST;
  const isBad = finds.some(({ bad }) => bad);
  if (!onPoint)
    return (
      <>
        {extra && (
          <p className={at(extra.extras.length || isBad ? "extra" : "extra none-extra")}>
            {/* "Did only what you asked" is praise, and it did it wrong. */}
            {!extra.extras.length && isBad ? "Nothing extra, but look at this:" : extra.says}
          </p>
        )}
        <ul className={at("finds")}>
          {finds.slice(0, most).map(({ says, bad }) => (
            <li key={says} className={at(bad ? "bad" : "")}>
              {says}
            </li>
          ))}
          {finds.length > most && <li>And {finds.length - most} more</li>}
        </ul>
      </>
    );
  const told = ({ says, who }: Finds[number]) => (
    <button key={says} type="button" onClick={() => onPoint(who)} onPointerEnter={() => onPoint(who)}>
      {says}
    </button>
  );
  const plain = finds.filter(({ bad }) => !bad);
  return (
    <ul className={at("finds")}>
      {finds
        .filter(({ bad }) => bad)
        .map((find) => (
          <li key={find.says} className={at("bad")}>
            {told(find)}
          </li>
        ))}
      {plain.length > 0 && <li className={at("counts")}>{plain.map(told)}</li>}
    </ul>
  );
}
