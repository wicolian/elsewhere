import type { Day } from "day-rules";
import { Link } from "wouter";
import { Strip, Canvas, arrange, draw } from "../../land";
import { ease } from "../../land/draw";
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
            <Link href={START.href} className="go">
              Try the day
            </Link>
          </div>
        )}
      </article>
    </section>
  );
}
