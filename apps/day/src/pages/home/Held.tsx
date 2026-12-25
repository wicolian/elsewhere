import { nameOf } from "day-rules";
import { useEffect, useMemo, useState } from "react";
import { still } from "../../live/still";

/** What each person writes back, for the made-up day on this page. */
const REPLIES = [
  "Of course. Go get him.",
  "Friday at 9 works for us.",
  "On my way at 10:30.",
  "Home is nicer anyway.",
];

export function Held() {
  const { broken, letters } = useMemo(() => still("parent", "fever", "ask"), []);
  const asks = letters.filter((letter) => letter.asks);
  /** how many have answered, or null while everything is held */
  const [answered, setAnswered] = useState<number | null>(null);
  useEffect(() => {
    if (answered === null || answered >= asks.length) return;
    const next = setTimeout(() => setAnswered(answered + 1), answered ? 900 : 1500);
    return () => clearTimeout(next);
  }, [answered, asks.length]);

  return (
    <section className="part held">
      <div className="words">
        <h2>Nobody hears a word until you say so.</h2>
        <p>
          Every fix knows who has to say yes and who only has to know. Their messages are written and held
          back. Change the words if you like. They leave once, together, when you pick that day.
        </p>
        <button
          type="button"
          className="go"
          aria-pressed={answered !== null}
          onClick={() => setAnswered(answered === null ? 0 : null)}
        >
          {answered === null ? "Make this my day" : "Hold them again"}
        </button>
      </div>
      <ul className={answered === null ? "slips waiting" : "slips sent"}>
        {letters.map((letter) => {
          const turn = asks.indexOf(letter);
          const yes = letter.asks && answered !== null && turn < answered;
          return (
            <li key={letter.to} className={yes ? "yes" : ""}>
              <span>
                <b>{nameOf(broken, letter.to)}</b>
                <em>{answered === null ? "Not sent" : yes ? "Yes" : letter.asks ? "Waiting" : "Told"}</em>
              </span>
              <p>{letter.text}</p>
              {yes && <p className="reply">{REPLIES[turn]}</p>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
