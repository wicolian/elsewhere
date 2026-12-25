import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { onTimePct, type Stats } from "market-sim";
import { minuteNow } from "../market/scene";
import { SAVE_TONIGHT, clock, coins, type CityView, type Market, type Track } from "../market/types";
import { Curve } from "./Curve";

const IDEAS = ["we send the food by boat", "we promise less and keep it", "Kilnhill waits till nine", "we hire nobody extra"];
const EVENING_ENDS = 300;

export function Clock({ city }: { city: CityView }) {
  const time = useRef<HTMLTimeElement>(null), now = useRef(city);
  now.current = city;
  useEffect(() => {
    const timer = setInterval(() => { if (time.current) time.current.textContent = clock(minuteNow(now.current)); }, 250);
    return () => clearInterval(timer);
  }, []);
  return <time ref={time}>{clock(minuteNow(city))}</time>;
}

/** Everything under the live city: what you are looking at, and the one thing to do about it. */
export function Dock({ market }: { market: Market }) {
  const { city, track, owner } = market, stormy = !!city?.links.some((l) => l.key === "b" && !l.open), over = !!city && city.minute >= EVENING_ENDS;
  if (over) return <div className="closed">
    <p className="big">Closing time.</p>
    <p>{Math.round(onTimePct(city.stats))}% of dinners came on time, with {coins(city.stats.cash)} coins in the till. {track && <Verdict track={track} />}</p>
    <button className="go" onClick={market.again}>Open a new evening</button>
  </div>;
  return <>
    {track && <Outcome track={track} />}
    {!owner ? <Offer lead="You are looking at somebody else’s market. You can send dinner to any house, but only they can call in the AIs."><button className="go" onClick={market.again}>Open your own</button></Offer>
      : stormy || track ? <Rescue market={market} again={!!track} />
        : <Offer lead="A pretend night market on a real app, running right now. A storm is on its way." small="Then see what eight AIs would do about it."><button className="go" onClick={market.breakBridge}>Break the bridge</button></Offer>}
    {city && !track && <Figures stats={city.stats} />}
  </>;
}

function Offer({ lead, small, children }: { lead?: string; small?: string; children: ReactNode }) {
  return <div className="offer">{lead && <p className="lead">{lead}</p>}<div className="acts">{children}</div>{small && <p className="small">{small}</p>}</div>;
}

/** One button does the whole thing. Whoever has an idea of their own can say it instead. */
function Rescue({ market, again }: { market: Market; again: boolean }) {
  const [asking, setAsking] = useState(false);
  if (asking) return <AskForm onAsk={market.start} onBack={() => setAsking(false)} />;
  return (
    <Offer lead={again ? undefined : "A pretend night market on a real app, running right now. Its main bridge just broke, and dinners are going late."}
      small="Each AI gets its own copy of the whole app. Nothing changes here until you pick one.">
      <button className="go" onClick={() => market.start(SAVE_TONIGHT)}>{again ? "Let 8 AIs try again" : "Let 8 AIs try to fix it"}</button>
      <button className="quiet" onClick={() => setAsking(true)}>Tell them what to try</button>
    </Offer>
  );
}

function Figures({ stats }: { stats: Stats }) {
  return <dl className="figures">
    <div><dt>On time</dt><dd>{Math.round(onTimePct(stats))}%</dd></div><div><dt>Coins</dt><dd>{coins(stats.cash)}</dd></div><div><dt>Angry</dt><dd>{stats.angry}</dd></div>
  </dl>;
}

const at = (points: Stats[], minute: number) => points.reduce((a, b) => (Math.abs(b.minute - minute) < Math.abs(a.minute - minute) ? b : a));

function Verdict({ track }: { track: Track }) {
  const now = track.actual[track.actual.length - 1];
  if (!now || !track.predicted.length) return <><b>It’s real now.</b> The copy already lived tonight. Watch it come true.</>;
  return <><b>It’s real now.</b> The copy said {Math.round(onTimePct(at(track.predicted, now.minute)))}% on time by this point, and it is {Math.round(onTimePct(now))}%.</>;
}

function Outcome({ track }: { track: Track }) {
  const end = track.predicted[track.predicted.length - 1];
  return <div className="outcome">
    <p><Verdict track={track} /></p>
    {end && <Curve small from={track.keptAt} until={end.minute}
      lines={[{ name: "What the copy said", points: track.predicted, color: "#6b749c", quiet: true }, { name: "What happened", points: track.actual, color: "#e0357f" }]} />}
  </div>;
}

function AskForm({ onAsk, onBack }: { onAsk: (question: string) => void; onBack: () => void }) {
  const [text, setText] = useState(""), [idea, setIdea] = useState(0);
  useEffect(() => { const timer = setInterval(() => setIdea((i) => (i + 1) % IDEAS.length), 4_200); return () => clearInterval(timer); }, []);
  const send = (e: FormEvent) => { e.preventDefault(); onAsk(text.trim() || IDEAS[idea]!); };
  return (
    <form className="ask" onSubmit={send}>
      <div className="line">
        <label htmlFor="question">What if</label>
        <input id="question" autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder={IDEAS[idea]} maxLength={140} autoComplete="off" enterKeyHint="go" />
        <button className="go">Try it 8 ways</button>
      </div>
      <p>Eight AIs each try this in their own copy. <button type="button" className="quiet" onClick={onBack}>Let them choose instead</button></p>
    </form>
  );
}
