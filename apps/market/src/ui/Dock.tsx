import { useEffect, useRef, useState, type FormEvent } from "react";
import { onTimePct, type Stats } from "market-sim";
import { minuteNow } from "../market/scene";
import { clock, coins, type CityView, type Market, type Track } from "../market/types";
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

/** Everything under the live city: how tonight is going, and the one question the page is about. */
export function Dock({ market }: { market: Market }) {
  const { city, track, owner } = market, stormy = !!city?.links.some((l) => l.key === "b" && !l.open), over = !!city && city.minute >= EVENING_ENDS;
  if (over) return <div className="closed">
    <p className="big">Closing time.</p>
    <p>{Math.round(onTimePct(city.stats))}% of orders came on time, with {coins(city.stats.cash)} coins in the till. {track && <Verdict track={track} />}</p>
    <button className="go" onClick={market.again}>Open a new evening</button>
  </div>;
  return <>
    {track && <Outcome track={track} />}
    <AskForm onAsk={market.start} owner={owner} hint={
      !owner ? <>This is somebody else’s city. You can send dinner to any house, but only they can ask. <button type="button" className="quiet" onClick={market.again}>Open your own</button></>
        : stormy ? "The Long Bridge is out and Kilnhill is waiting. Eight agents each copy this city, live the evening, and come back with a plan."
          : <>A pretend market, really running. A storm is on its way. <button type="button" className="quiet" onClick={market.breakBridge}>Bring it now</button></>} />
    {city && !track && <Figures stats={city.stats} />}
  </>;
}

function Figures({ stats }: { stats: Stats }) {
  return <dl className="figures">
    <div><dt>On time</dt><dd>{Math.round(onTimePct(stats))}%</dd></div><div><dt>Coins</dt><dd>{coins(stats.cash)}</dd></div><div><dt>Angry</dt><dd>{stats.angry}</dd></div>
  </dl>;
}

const at = (points: Stats[], minute: number) => points.reduce((a, b) => (Math.abs(b.minute - minute) < Math.abs(a.minute - minute) ? b : a));

function Verdict({ track }: { track: Track }) {
  const now = track.actual[track.actual.length - 1];
  if (!now || !track.predicted.length) return <>The copy said how tonight would go. Watch it happen.</>;
  return <>The copy said {Math.round(onTimePct(at(track.predicted, now.minute)))}% on time by now. It is {Math.round(onTimePct(now))}%.</>;
}

function Outcome({ track }: { track: Track }) {
  const end = track.predicted[track.predicted.length - 1];
  return <div className="outcome">
    <p><Verdict track={track} /></p>
    {end && <Curve small from={track.keptAt} until={end.minute}
      lines={[{ name: "What the copy said", points: track.predicted, color: "#6b749c", quiet: true }, { name: "What happened", points: track.actual, color: "#e0357f" }]} />}
  </div>;
}

function AskForm({ onAsk, owner, hint }: { onAsk: (question: string) => void; owner: boolean; hint: React.ReactNode }) {
  const [text, setText] = useState(""), [idea, setIdea] = useState(0);
  useEffect(() => { const timer = setInterval(() => setIdea((i) => (i + 1) % IDEAS.length), 4_200); return () => clearInterval(timer); }, []);
  const send = (e: FormEvent) => { e.preventDefault(); onAsk(text.trim() || IDEAS[idea]!); };
  return (
    <form className="ask" onSubmit={send}>
      {owner && <div className="line">
        <label htmlFor="question">What if</label>
        <input id="question" value={text} onChange={(e) => setText(e.target.value)} placeholder={IDEAS[idea]} maxLength={140} autoComplete="off" enterKeyHint="go" />
        <button className="go">Try it eight ways</button>
      </div>}
      <p>{hint}</p>
    </form>
  );
}
