// Inside a copy. It is the same list with the same buttons, and the way to make it real.
import { at } from "./at";
import { useEffect, useRef, useState } from "react";
import type { FunctionReturnType } from "convex/server";
import type { api } from "../../../convex/_generated/api";
import type { Extra } from "../../../convex/shop/asked";
import { list } from "../../../convex/shop/words";
import { Found, type Agent } from "./Copies";
import { quoted } from "./deeds";
import { useFound } from "./found";
import { List } from "./List";
import { sorry } from "./sorry";

export type Kept = Extract<FunctionReturnType<typeof api.shop.runs.keep>, { ok: true }> & {
  /** What it had done and you did not want. */
  left?: string[];
};
type Clash = Extract<FunctionReturnType<typeof api.shop.runs.keep>, { ok: false }>;
type Props = {
  agent: Pick<Agent, "name" | "state" | "said" | "calls">;
  /** What it was told to do, when we know. */
  job?: string;
  /** Ask for it to become real. What changed in both places is only settled when you say how. */
  keep: (settle: "world" | "reality" | undefined, without: Extra[]) => Promise<Kept | Clash>;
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

export function Inside({ agent, job, keep, other, nothing, order, now, open, onOpen, onKept }: Props) {
  const { extra, finds, isKnown, isSame, marks } = useFound(job ?? null);
  const extras = extra?.extras ?? [];
  // Nothing that nobody asked for becomes real by itself.
  const [wanted, setWanted] = useState<string[]>([]);
  const without = extras.filter(({ says }) => !wanted.includes(says));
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
      const kept = await keep(settle, without);
      if (kept.ok) return onKept({ ...kept, left: without.map(({ says }) => says) });
      setClash(kept);
      setState({ busy: false, trouble: null });
    } catch (error) {
      setState({ busy: false, trouble: sorry(error) });
    }
  };
  const point = (who: number[]) => setAbout(who);
  const isWorking = agent.state === "working",
    isLikeTheShop = !!nothing && isSame;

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
                {!isWorking && without.length > 0 ? "Make the rest real" : "Make it real"}
              </button>
              <button type="button" className={at("secondary small")} onClick={other.go}>
                {other.says}
              </button>
            </>
          )}
          {state.trouble && <p role="alert">{state.trouble}</p>}
        </div>
        {agent.said && !isSame && !extras.length && (
          <p className={at("words")}>
            <small>It says</small> {quoted(agent.said)}
          </p>
        )}
        {!isWorking && extras.length > 0 && (
          <fieldset className={at("extras")} disabled={state.busy}>
            <legend>
              You did not ask for {extras.length === 1 ? "this. Tick it" : "these. Tick one"} to keep it.
            </legend>
            {extras.map(({ says, who }) => (
              <label key={says} onPointerEnter={() => point(who)}>
                <input
                  type="checkbox"
                  checked={wanted.includes(says)}
                  onChange={({ target }) => {
                    point(who);
                    setWanted((was) => (target.checked ? [...was, says] : was.filter((one) => one !== says)));
                  }}
                />
                {says}
              </label>
            ))}
          </fieldset>
        )}
        {isWorking ? (
          <p className={at("does")}>{agent.calls.at(-1)?.says ?? "Reading the list."}</p>
        ) : isLikeTheShop ? (
          <p className={at("does")}>{nothing}</p>
        ) : extras.length > 0 && !finds.length ? null : (
          <Found {...{ agent, isKnown, finds }} onPoint={point} />
        )}
      </header>
      <List {...{ order, now, open, onOpen, about }} marks={marks} />
    </section>
  );
}
