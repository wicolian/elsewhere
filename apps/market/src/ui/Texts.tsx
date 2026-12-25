import { useEffect, useRef, useState } from "react";
import { HOME_BY_ID } from "market-sim";
import type { CityView } from "../market/types";
import type { Press } from "../press/press";
import { Pinned } from "./Pinned";

const AT_ONCE = 5, STAGGER_MS = 420, STAY_MS = 5_200;
type Text = CityView["messages"][number];
const nameOf = (t: Text) => `${t.at} ${t.home} ${t.text}`;

/** Texts that really went out, over the homes they went to. A held text never shows up here until its plan is kept. */
export function Texts({ press, messages, waiting }: { press: Press | null; messages: Text[]; /** the city is out of sight, so hold them */ waiting: boolean }) {
  const seen = useRef<Set<string> | null>(null), [showing, setShowing] = useState<Text[]>([]), timers = useRef<number[]>([]);
  useEffect(() => {
    if (!seen.current) { seen.current = new Set(messages.map(nameOf)); return; }
    if (waiting) return;
    const fresh = messages.filter((t) => !seen.current!.has(nameOf(t)));
    fresh.forEach((t) => seen.current!.add(nameOf(t)));
    spread(fresh).forEach((text, i) => timers.current.push(
      window.setTimeout(() => setShowing((now) => [...now, text]), i * STAGGER_MS),
      window.setTimeout(() => setShowing((now) => now.filter((t) => t !== text)), i * STAGGER_MS + STAY_MS),
    ));
  }, [messages, waiting]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  return showing.map((text) => {
    const home = HOME_BY_ID.get(text.home);
    return home && <Pinned key={nameOf(text)} press={press} print="real" x={home.x} y={home.y} up={2} className="text"><b>{text.to}</b> {text.text}</Pinned>;
  });
}

/** A few texts from different streets, not five on top of each other. */
function spread(texts: Text[]): Text[] {
  const far: Text[] = [];
  for (const text of texts) {
    const home = HOME_BY_ID.get(text.home);
    if (home && far.length < AT_ONCE && far.every((t) => { const h = HOME_BY_ID.get(t.home)!; return Math.hypot(h.x - home.x, h.y - home.y) > 3; })) far.push(text);
  }
  return far;
}
