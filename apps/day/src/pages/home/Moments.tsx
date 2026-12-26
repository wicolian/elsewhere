import type { Day } from "day-rules";
import { useState } from "react";
import { Link } from "wouter";
import { Strip, Canvas, arrange, draw } from "../../land";
import { server } from "../../live/account";
import { ease } from "../../land/draw";
import { Talk, wordsOf } from "../day/Talk";
import { broken } from "./film";
import { START } from "./pitch";

export type SampleFilm = { days: Day[]; letter: string };
export function Moments({ days, letter }: SampleFilm) {
  return (
    <section className="moments" aria-label="How it works">
      <article>
        <h2>One call from school.</h2>
        <p>Leo has a fever. Who can take him home?</p>
        <Canvas
          label="The pitch and the dentist both clash with looking after Leo."
          paint={({ width, height, brush, time, calm }) => {
            const land = {
              x: width / 2,
              y: height * 0.56,
              u: Math.min(height * 0.215, width / 16),
              w: width * 0.94,
              angle: 0,
            };
            const progress = calm ? 1 : ease(time / 775);
            draw(brush, {
              land,
              model: arrange(land, broken),
              progress,
              breakage: progress,
              flood: 1,
              clock: 720,
              onWalk: false,
            });
            return progress < 1;
          }}
        />
      </article>
      <article>
        <h2>Eight ways through.</h2>
        <p>Open one. Move the dentist. Your real day stays put.</p>
        <div className="miniatures">
          {days.map((day, i) => (
            <Strip key={i} day={day} real={broken} />
          ))}
        </div>
      </article>
      <article>
        <h2>Dad gets a say.</h2>
        <p>If he can’t help, the planners try again.</p>
        {letter && (
          <div className="example">
            <i aria-hidden="true" />
            <p>{letter}</p>
            <Answer />
            <Link href={START.href} className="go">
              Try the day
            </Link>
          </div>
        )}
      </article>
      {server && (
        <article>
          <h2>Or a whole team.</h2>
          <p>Somebody is out sick. See who can take what before you ask anybody.</p>
          <div className="town-picture">
            <img
              src="/town.webp"
              alt="Seven people in one small town, each where their day has them now."
              width="1640"
              height="1248"
              loading="lazy"
            />
            <Link href="/team" className="go">
              Open the town
            </Link>
          </div>
        </article>
      )}
    </section>
  );
}

/** Dad says it himself. Only after a tap: nobody expects a voice on a front page. */
function Answer() {
  const [at, go] = useState<"waits" | "speaks" | "said">("waits");
  if (at === "speaks") return <Talk line="dad-no" done={() => go("said")} />;
  return (
    <figure className="talk">
      <div>
        <img src="/talk/dad-no.webp" alt="Dad, a small toy man" loading="lazy" />
        <button type="button" className="secondary" onClick={() => go("speaks")}>
          {at === "said" ? "Hear it again" : "Hear Dad’s answer"}
        </button>
      </div>
      {at === "said" && <figcaption>{wordsOf("dad-no")}</figcaption>}
    </figure>
  );
}
