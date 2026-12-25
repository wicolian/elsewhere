import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { How } from "./how/How";
import { cityScene, minuteNow } from "./market/scene";
import { SAVE_TONIGHT, type AskView, type CityView, type Market } from "./market/types";
import { onTimePct } from "market-sim";
import { emptyScene, type Scene } from "./press/model";
import { MIDDLE, type Press, type Print } from "./press/press";
import { Clock, Dock } from "./ui/Dock";
import { Doors } from "./ui/Doors";
import { useHeight, useOpening, usePress, useSize } from "./ui/hooks";
import { layout, type Rect, type View } from "./ui/layout";
import { Pinned } from "./ui/Pinned";
import { Sheet } from "./ui/Sheet";
import { Slot } from "./ui/Slot";
import { Texts } from "./ui/Texts";
import { STAGE, WorldPrint } from "./ui/WorldPrint";

const FLOOD_MS = 1_700, FLOOD_FROM: [number, number] = [0.62, 0.5];
const MARKET: [number, number] = [25, 16], KILNHILL: [number, number] = [34, 12], LONG_BRIDGE: [number, number] = [34, 12];
const nextFrame = () => new Promise<number>((done) => requestAnimationFrame(done));

export function App({ market }: { market: Market }) {
  const { city, track } = market, size = useSize(), opening = useOpening(5_200);
  const canvas = useRef<HTMLCanvasElement>(null), { press, broken } = usePress(canvas);
  const [view, setView] = useState<View>("city"), [chosen, setChosen] = useState<number | null>(null);
  const [keeping, setKeeping] = useState(false), [landing, setLanding] = useState<Rect | null>(null);
  const [head, headRef] = useHeight(104), [foot, footRef] = useHeight(size.width < 760 ? 236 : 150);

  // Once a plan is kept its copy is gone from the server. The page still shows it until the ink has dried.
  const last = useRef({ ask: market.ask, review: null as ReturnType<Market["useReview"]> });
  const ask = keeping ? last.current.ask : market.ask, agent = chosen === null ? null : ask?.agents[chosen] ?? null;
  const trace = market.useTrace(agent?.trace ?? null), live = market.useReview(view === "review" && !keeping ? agent?.world ?? null : null);
  const review = keeping ? last.current.review : live;
  if (!keeping) last.current = { ask, review };

  useEffect(() => { if (ask) setView((now) => (now === "city" ? "asking" : now)); else { setView("city"); setChosen(null); } }, [ask?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { window.scrollTo({ top: 0 }); }, [view]);

  const ranks = ask?.state === "ready" ? ask.agents.map((a) => a.rank ?? 9).join() : null;
  const L = useMemo(() => {
    const rank = ranks?.split(",").map(Number), order = rank ? rank.map((_, i) => i).sort((a, b) => rank[a]! - rank[b]!) : null;
    return layout({ view, ...size, chosen, head, foot, order });
  }, [view, size, chosen, head, foot, ranks]);
  const now = useRef<CityView | null>(city);
  now.current = city;
  const reality = useCallback((): Scene => (now.current ? cityScene(now.current, minuteNow(now.current)) : emptyScene()), []);
  const broke = !!city?.links.some((l) => l.key === "b" && !l.open), tall = L.reality.h > L.reality.w;

  async function keep(settle: Record<string, "reality" | "world">) {
    if (!agent || !press) return;
    setKeeping(true);
    if (!(await market.keep(agent.world, settle))) return setKeeping(false);
    const print = press.prints.get(`w${agent.index}`)!, real = press.prints.get("real")!, big = L.worlds[agent.index]!;
    await flood(print, Math.hypot(big.w, big.h) * 0.72);
    // The copy is now full colour, so reality can take its place in a single frame and nobody sees the swap.
    flushSync(() => setLanding(big));
    Object.assign(real, { zoom: print.zoom, look: print.look }); Object.assign(print, { density: 0, to: { density: 0 } });
    await nextFrame(); await nextFrame();
    setView("city"); setChosen(null); setLanding(null); setKeeping(false); market.clear();
  }

  return (
    <main className={`view-${view} ${L.phone ? "phone" : ""}`} style={{ minHeight: L.height || undefined }}>
      <div className="sheetfeed"><canvas ref={canvas} className="press" aria-hidden="true" /></div>
      {broken && <p className="nogl">This page draws with WebGL, and this browser has it turned off. Turn on hardware acceleration and reload.</p>}
      <Slot press={press} id="real" rect={landing ?? L.reality} jump={!!landing} order={view === "city" ? 20 : 0} ink="#2438a6" scene={reality}
        start={{ zoom: 2.7, look: [24, 17], density: 1 }} to={{ density: 1, full: 1, ...framing(view, tall, opening, broke) }} />
      {ask?.agents.map((a) => (
        <World key={`${ask.id} ${a.index}`} market={market} press={press} agent={a} rect={L.worlds[a.index]!} caption={L.caption} view={view} chosen={chosen === a.index}
          reality={reality} onOpen={() => { setChosen(a.index); setView("review"); }} />
      ))}

      {city && <Texts press={press} messages={city.messages} waiting={view !== "city"} />}
      {view === "city" && <>
        <Doors press={press} rect={L.reality} onOrder={market.order} />
        {broke && !track && <Pinned press={press} print="real" x={LONG_BRIDGE[0]} y={LONG_BRIDGE[1]} up={0.4} className="sign">The Long Bridge is out</Pinned>}
        <header ref={headRef} className="notch" style={{ left: L.phone ? 0 : L.reality.x, top: L.phone ? 0 : L.reality.y }}>
          <p><b>Elsewhere</b> <a href="#how" className="quiet" onClick={(e) => { e.preventDefault(); document.getElementById("how")?.scrollIntoView({ behavior: "smooth" }); }}>How it works</a></p>
          <h1>Let AI loose on your live app. Nothing is real until you say so.</h1>
        </header>
        <p className="tag" style={{ left: L.reality.x, top: L.reality.y + L.reality.h }}>{city ? <>Halfmoon Market, live, <Clock city={city} /></> : "Lighting the lamps"}</p>
        <section ref={footRef} className={`dock ${track ? "tracked" : ""}`} style={{ left: L.margin, top: L.reality.y + L.reality.h, width: L.reality.w }}><Dock market={market} /></section>
        <How top={L.height} />
      </>}

      {view === "asking" && ask && <>
        <header ref={headRef} className="top" style={{ left: L.margin, width: size.width - L.margin * 2 }}>
          <Progress ask={ask} />
          <button className="quiet" onClick={market.clear}>Throw all eight away</button>
        </header>
        <div className="cap reality" style={{ left: L.reality.x, top: L.reality.y + L.reality.h, width: L.reality.w }}>
          <p className="who"><b>The real market</b> {city && <Clock city={city} />}</p><p className="say">Nothing here has changed</p>
        </div>
      </>}

      {view === "review" && ask && agent && L.sheet && (
        <aside className="sheet" style={{ left: L.sheet.x, top: L.sheet.y, width: L.sheet.w, height: L.sheet.h || undefined }}>
          <Sheet key={agent.world} agent={agent} baseline={ask.baseline} nothing={ask.nothing} review={review} trace={trace} keeping={keeping} owner={market.owner}
            onKeep={keep} onBack={() => { setView("asking"); setChosen(null); }} />
        </aside>)}
      {market.notice && <p className="notice" role="alert">{market.notice}</p>}
    </main>
  );
}

/** Says what is going on in one line, and what to do about it in the next. */
function Progress({ ask }: { ask: AskView }) {
  const own = ask.question !== SAVE_TONIGHT, best = ask.state === "ready" ? ask.agents.find((a) => a.rank === 1) : undefined;
  const nothing = ask.baseline && Math.round(onTimePct(ask.baseline)), won = best?.best && nothing !== null && Math.round(best.best.onTimePct) > nothing;
  const title = won ? `${best.name} got ${Math.round(best.best!.onTimePct)}% of dinners there on time. Doing nothing gets ${nothing}%.`
    : own ? `What if ${ask.question.replace(/\?+$/, "")}?` : "Eight AIs are fixing it, each in its own copy of the app";
  return <>
    <h1>{title}</h1>
    <p role="status">{ask.state === "ready" ? "Open any copy to see what that AI did. Keep the one you like and it becomes real." : "In every copy, bright colour is what the AI changed. The rest is still the real market."}{" "}
      {ask.mode === "scripted" && "These eight follow rules, not a model."} {own && ask.note}</p>
  </>;
}

/** A copy asks for its own recording, so a new one redraws one print and not the page. */
function World({ market, ...rest }: { market: Market } & Omit<React.ComponentProps<typeof WorldPrint>, "trace">) {
  return <WorldPrint {...rest} trace={market.useTrace(rest.agent.trace)} />;
}

/** Where the camera stands over the real city. */
function framing(view: View, tall: boolean, opening: boolean, broke: boolean): NonNullable<Print["to"]> {
  if (view === "asking") return STAGE;
  if (view === "review") return { zoom: 1, look: MIDDLE };
  if (tall) return { zoom: 2.35, look: broke ? KILNHILL : MARKET };
  return opening ? { zoom: 2.4, look: MARKET } : { zoom: 1.06, look: MIDDLE };
}

/** Full colour spreads over a one ink print from the market outwards. */
async function flood(print: Press["prints"] extends Map<string, infer P> ? P : never, reach: number) {
  const began = performance.now();
  for (let done = 0; done < 1;) {
    done = Math.min(1, ((await nextFrame()) - began) / FLOOD_MS);
    const eased = done < 0.5 ? 2 * done * done : 1 - (2 - 2 * done) ** 2 / 2;
    print.flood = [...FLOOD_FROM, 1 + reach * eased];
  }
}
