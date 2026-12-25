import { nameThing } from "day-rules";
import type { DayApp } from "../../live/types";

/** What we have to know before the day can be right. One tap answers it. */
export const Questions = ({ app }: { app: DayApp }) =>
  app.state!.questions.map(({ key, says, answers }) => (
    <fieldset key={key} className="asked">
      <legend>{says}</legend>
      {answers.map((answer, i) => (
        <button key={answer} type="button" onClick={() => app.answer(key, i)}>
          {answer}
        </button>
      ))}
    </fieldset>
  ));

/** Two things that nobody can move, and only one of you. No plan solves that, so we don't look for one. */
export function Choose({ app }: { app: DayApp }) {
  const { day, choice } = app.state!;
  return (
    <section className="dock broken" aria-label="What you can choose between">
      <p>{choice!.says}</p>
      <div className="acts">
        {day.things
          .filter(({ key }) => choice!.things.includes(key))
          .map((thing) => (
            <button key={thing.key} type="button" className="quiet" onClick={() => app.giveUp(thing.key)}>
              Miss {nameThing(thing)}
            </button>
          ))}
      </div>
    </section>
  );
}
