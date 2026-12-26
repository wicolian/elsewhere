// Inside a copy. It is the same list with the same buttons, and the way to make it real.
import { at } from "./at";
import { useEffect, useRef, useState } from "react";
import { useQuery } from "convex-elsewhere/react";
import type { FunctionReturnType } from "convex/server";
import { api } from "../../../convex/_generated/api";
import { list } from "../../../convex/shop/words";
import { visitor } from "../../live/visitor";
import { Found, type Agent } from "./Copies";
import { marksOf, quoted } from "./deeds";
import { List } from "./List";
import { sorry } from "./sorry";

export type Kept = Extract<FunctionReturnType<typeof api.shop.runs.keep>, { ok: true }>;
type Clash = Extract<FunctionReturnType<typeof api.shop.runs.keep>, { ok: false }>;
type Props = {
  agent: Pick<Agent, "name" | "state" | "said" | "calls">;
  /** Ask for it to become real. What changed in both places is only settled when you say how. */
  keep: (settle?: "world" | "reality") => Promise<Kept | Clash>;
  /** The other way out. */
  other: { says: string; go: () => void };
  /** Said while the copy is still like the shop. There is nothing to make real then. */
  nothing?: string;
  order: number[];
  now: number;
  open: number | null;
  onOpen: (no: number | null) => void;
  onKept: (kept: Kept) => void;
};

export function Inside({ agent, keep, other, nothing, order, now, open, onOpen, onKept }: Props) {
  const me = { visitor: visitor() };
  const rows = useQuery(api.shop.counter.view, me),
    look = useQuery(api.shop.look.look, me);
  const [about, setAbout] = useState<number[]>([]);
  const [clash, setClash] = useState<Clash | null>(null);
  const [state, setState] = useState<{ busy: boolean; trouble: string | null }>({
    busy: false,
    trouble: null,
  });
  const top = useRef<HTMLHeadingElement>(null);
  useEffect(() => top.current?.focus({ preventScroll: true }), []);

  const makeReal = async (settle?: "world" | "reality") => {
    setState({ busy: true, trouble: null });
    try {
      const kept = await keep(settle);
      if (kept.ok) return onKept(kept);
      setClash(kept);
      setState({ busy: false, trouble: null });
    } catch (error) {
      setState({ busy: false, trouble: sorry(error) });
    }
  };
  const nameOf = (no: number) => rows?.find((row) => row.no === no)?.name ?? "";
  const point = (who: number[]) => setAbout(who);
  const isWorking = agent.state === "working",
    isLikeTheShop = !!nothing && !look?.finds.length;

  return (
    <section className={at("plaster inside")} aria-label={`Inside the copy of ${agent.name}`}>
      <header className={at("band")}>
        <h2 ref={top} tabIndex={-1}>
          Inside the copy of {agent.name}
        </h2>
        <div className={at(clash ? "ways choice" : "ways")}>
          {clash ? (
            <>
              <p>The {list(clash.about)} changed here and in the shop. Which one counts?</p>
              <button
                type="button"
                className={at("go")}
                disabled={state.busy}
                onClick={() => void makeReal("world")}
              >
                The copy
              </button>
              <button
                type="button"
                className={at("secondary small")}
                disabled={state.busy}
                onClick={() => void makeReal("reality")}
              >
                The shop
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className={at("go")}
                disabled={isWorking || isLikeTheShop || state.busy}
                onClick={() => void makeReal()}
              >
                Make it real
              </button>
              <button type="button" className={at("secondary small")} onClick={other.go}>
                {other.says}
              </button>
            </>
          )}
          {state.trouble && <p role="alert">{state.trouble}</p>}
        </div>
        {agent.said && !!look?.finds.length && (
          <p className={at("words")}>
            <small>It says</small> {quoted(agent.said)}
          </p>
        )}
        {!isWorking && !!look?.finds.length && <small className={at("ours")}>Our checks found</small>}
        {isWorking ? (
          <p className={at("does")}>{agent.calls.at(-1)?.says ?? "Reading the list."}</p>
        ) : isLikeTheShop ? (
          <p className={at("does")}>{nothing}</p>
        ) : (
          <Found agent={agent} finds={look?.finds ?? []} onPoint={point} />
        )}
      </header>
      <List
        {...{ order, now, open, onOpen, about }}
        marks={(one) => (look ? marksOf(one, look.deeds, nameOf) : [])}
      />
    </section>
  );
}
