import { useState } from "react";
import { onTimePct, type Stats } from "market-sim";
import { WORLD_INKS } from "../press/inks";
import { coins, type AgentView, type Review, type TraceView } from "../market/types";
import { Curve } from "./Curve";

type Props = { agent: AgentView; baseline: Stats | null; nothing: Stats[]; review: Review | null; trace: TraceView | null; keeping: boolean; owner: boolean; onKeep: (settle: Record<string, "reality" | "world">) => void; onBack: () => void };

export function Sheet({ agent, baseline, nothing, review, trace, keeping, owner, onKeep, onBack }: Props) {
  const [settle, setSettle] = useState<Record<string, "reality" | "world">>({});
  const ink = WORLD_INKS[agent.index]!.hex, clashes = review?.clashes ?? [], open = clashes.filter((c) => !settle[c.key]).length;
  const rows: [string, string, string][] = agent.best && baseline ? [["Orders on time", `${Math.round(onTimePct(baseline))}%`, `${Math.round(agent.best.onTimePct)}%`], ["Coins at closing", coins(baseline.cash), coins(agent.best.cash)], ["Angry customers", String(baseline.angry), String(agent.best.angry)]] : [];
  return (
    <div className="sheet-in" style={{ "--world": ink } as React.CSSProperties}>
      <button className="quiet back" onClick={onBack}>All eight copies</button>
      <h2>{agent.name}’s plan</h2>
      <p className="temper">{agent.temper}. Ran the whole evening {agent.dreams === 1 ? "once" : `${agent.dreams} times`} in its own copy to get here.</p>
      <table className="versus"><thead><tr><th scope="col"><span className="hide">Measure</span></th><th scope="col">Do nothing</th><th scope="col">This plan</th></tr></thead>
        <tbody>{rows.map(([k, a, b]) => <tr key={k}><th scope="row">{k}</th><td>{a}</td><td className="new">{b}</td></tr>)}</tbody></table>
      {trace && nothing.length > 0 && <Curve from={trace.trace.from} until={trace.trace.until} lines={[{ name: "Do nothing", points: nothing, color: "#8089a8", quiet: true }, { name: "This plan", points: trace.trace.curve, color: ink }]} />}
      {review && <>
        <h3>What will change in the real market</h3>
        <ul className="changes">{review.sentences.map((s) => <li key={s.text}>{s.text}</li>)}</ul>
        {review.held.length > 0 && <><h3>Held back until you say so</h3><ul className="held">{review.held.map((h) => <li key={h.label}><b>{h.count}</b> {h.label}</li>)}</ul></>}
        {clashes.map((c) => <fieldset key={c.key} className="clash"><legend>{c.sentence}</legend>
          <label><input type="radio" name={c.key} checked={settle[c.key] === "reality"} onChange={() => setSettle({ ...settle, [c.key]: "reality" })} /> Keep what is real now: {c.reality}</label>
          <label><input type="radio" name={c.key} checked={settle[c.key] === "world"} onChange={() => setSettle({ ...settle, [c.key]: "world" })} /> Use this plan: {c.world}</label></fieldset>)}
      </>}
      <div className="commit">
        <button className="make" disabled={!review || keeping || open > 0 || !owner} onClick={() => onKeep(settle)}>{keeping ? "Making it real" : "Make it real"}</button>
        <p>{!owner ? "Only the person who opened this market can do this." : open ? `The real market moved while you were reading. Settle ${open === 1 ? "one thing" : `${open} things`} above first.` : review ? `Changes ${review.zeroCopied.rowsChanged} of ${review.zeroCopied.rowsInCity} rows in the real market, all at once.` : "Comparing with the real market"}</p>
      </div>
    </div>
  );
}
