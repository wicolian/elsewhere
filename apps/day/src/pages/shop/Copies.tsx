// Three copies next to the shop, one for each agent. A customer is on the same line in all of them.
import { at } from "./at";
import { useQuery, World } from "convex-elsewhere/react";
import type { FunctionReturnType } from "convex/server";
import { api } from "../../../convex/_generated/api";
import type { Finds, Look } from "./look";
import { visitor } from "../../live/visitor";
import { quoted, marksOf } from "./deeds";

export type Agent = NonNullable<FunctionReturnType<typeof api.shop.runs.now>>["agents"][number];
/** What each was told besides your words, while it has done nothing yet. */
const READING: Record<string, string> = {
  Careful: "Was told to change as little as it can.",
  Plain: "Was told nothing but your words.",
  Thorough: "Was told to do the whole job.",
};
/** So many sentences fit above the list of one copy. */
const MOST = 3;
type Props = {
  agents: Agent[];
  order: number[];
  open: number | null;
  onOpen: (no: number | null) => void;
  onEnter: (world: string) => void;
};

export const Copies = ({ agents, ...rest }: Props) => (
  <div className={at("copies")}>
    {agents.map((agent) => (
      <World key={agent.world} id={agent.world}>
        <Copy agent={agent} {...rest} />
      </World>
    ))}
  </div>
);

function Copy({ agent, order, open, onOpen, onEnter }: Omit<Props, "agents"> & { agent: Agent }) {
  const rows = useQuery(api.shop.counter.view, { visitor: visitor() });
  const look: Look | null | undefined = useQuery(api.shop.look.look, { visitor: visitor() });
  const nameOf = (no: number) => rows?.find((row) => row.no === no)?.name ?? "";
  return (
    <section className={at(`plaster ${agent.state}`)} aria-label={`The copy of ${agent.name}`}>
      <header className={at("band")}>
        <h2>{agent.name}</h2>
        {agent.state === "working" ? (
          <p className={at("does")} aria-live="polite">
            {agent.calls.at(-1)?.says ?? READING[agent.name] ?? "Reading the list."}
          </p>
        ) : (
          <Found agent={agent} finds={look?.finds ?? []} />
        )}
        <button type="button" className={at("secondary small")} onClick={() => onEnter(agent.world)}>
          Look inside
        </button>
      </header>
      <ol>
        {order.map((no) => {
          const there = rows?.find((row) => row.no === no);
          const marks = there && look ? marksOf(there, look.deeds, nameOf) : [];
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
  finds,
  onPoint,
}: {
  agent: Pick<Agent, "state" | "said">;
  finds: Finds;
  /** Inside a copy there is room for all of it, and a sentence shows whom it is about. */
  onPoint?: (who: number[]) => void;
}) {
  if (agent.state === "failed")
    return <p className={at("does")}>The AI did not answer. Try again in a minute.</p>;
  if (!finds.length) return <p className={at("does")}>Changed nothing. {agent.said && quoted(agent.said)}</p>;
  if (!onPoint)
    return (
      <ul className={at("finds")}>
        {finds.slice(0, MOST).map(({ says, bad }) => (
          <li key={says} className={at(bad ? "bad" : "")}>
            {says}
          </li>
        ))}
        {finds.length > MOST && <li>And {finds.length - MOST} more</li>}
      </ul>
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
