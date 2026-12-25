import { useCallback, useMemo, useRef, type CSSProperties } from "react";
import { replay } from "../market/scene";
import { clock, type AgentView, type TraceView } from "../market/types";
import { WORLD_INKS } from "../press/inks";
import type { Scene } from "../press/model";
import { MIDDLE, type Press } from "../press/press";
import type { Rect, View } from "./layout";
import { Slot } from "./Slot";

/** The copies are framed on the market, the Long Bridge and Kilnhill, because that is where plans differ. */
export const STAGE = { zoom: 1.5, look: [32.5, 13.5] as [number, number] };
const REPLAY_MS = 9_000, HOLD_MS = 1_600;

type Props = {
  press: Press | null; agent: AgentView; trace: TraceView | null; rect: Rect; caption: number; view: View; chosen: boolean;
  /** what this copy looks like before it has written anything */ reality: () => Scene;
  onOpen: () => void;
};

/** One agent's copy of the city: a print that replays the evening it lived, and the words under it. */
export function WorldPrint({ press, agent, trace, rect, caption, view, chosen, reality, onOpen }: Props) {
  const time = useRef<HTMLTimeElement>(null), ink = WORLD_INKS[agent.index]!, delay = view === "asking" ? 60 + agent.index * 85 : 0;
  const evening = useMemo(() => trace && { at: replay(trace.trace, trace.links), from: trace.trace.from, until: trace.trace.until, began: performance.now() }, [trace]);
  const scene = useCallback((now: number): Scene => {
    if (!evening) return reality();
    const played = Math.min(1, ((now - evening.began) % (REPLAY_MS + HOLD_MS)) / REPLAY_MS), minute = evening.from + (evening.until - evening.from) * played;
    const label = clock(minute);
    if (time.current && time.current.textContent !== label) time.current.textContent = label;
    return evening.at(minute);
  }, [evening, reality]);

  const { best } = agent, done = agent.state === "done" && best;
  const doing = agent.state !== "dreaming" ? agent.doing : agent.dreams > 1 ? `Running the evening again, try ${agent.dreams}` : "Running the evening to see how it goes";
  return <>
    <Slot press={press} id={`w${agent.index}`} rect={rect} delay={delay} order={1 + agent.index + (chosen ? 10 : 0)} ink={ink.hex} scene={scene}
      start={{ density: 0, full: 0, zoom: 1.06, look: MIDDLE }}
      to={{ density: view === "city" ? 0 : 1, ...(view === "asking" ? STAGE : { zoom: chosen ? 1.12 : 1, look: MIDDLE }) }} />
    {view !== "city" && !chosen && (
      <button className={`cap ${best ? "" : "waiting"}`} onClick={onOpen} disabled={!best}
        style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h + caption, transitionDelay: `${delay}ms`, "--world": ink.hex } as CSSProperties}
        aria-label={`${agent.name}, ${agent.temper}. ${best ? `${best.onTimePct} percent on time. Open this plan` : doing}`}>
        {view === "asking" && <span className="under" style={{ top: rect.h, animationDelay: `${1150 + agent.index * 70}ms` }}>
          <span className="who"><b>{agent.name}</b> {agent.temper}</span>
          <span className="say">{done ? agent.plan.join(". ") || "Changes nothing" : doing}</span>
          <span className="num">{done ? <>{Math.round(best.onTimePct)}% <small>on time</small></> : <time ref={time} />}</span>
          {agent.rank === 1 && <span className="first">Best plan</span>}
        </span>}
      </button>)}
  </>;
}
