import {
  arriveLate,
  asksWhen,
  clock,
  inside,
  isCrowd,
  leaveOut,
  nameOf,
  nameThing,
  needsTrust,
  openingOf,
} from "day-rules";
import { useMemo, useState } from "react";
import type { DayApp } from "../../live/types";
import { Mic } from "../../ui/Mic";
import { Notice } from "../../ui/Notice";
import { ANY_TIME } from "../../../convex/words/late";
import { ALONE } from "../../../convex/talk/stuck";
import { Tell } from "./Dock";
import { Asks } from "./Stuck";

/** What we have to know before the day can be right. One tap answers it. */
export const Questions = ({ app }: { app: DayApp }) =>
  app.state!.questions.map(({ key, says, answers }) => (
    <Question key={key} app={app} says={says} answers={answers} pick={(i) => app.answer(key, i)} />
  ));

type QuestionProps = { app: DayApp; says: string; answers: string[]; pick(answer: number): void };
/** Hours are only a guess, so next to them you can say your own, or leave it to us. */
function Question({ app, says, answers, pick }: QuestionProps) {
  const [isOwn, ask] = useState(false);
  const isWhen = asksWhen(says);
  return (
    <fieldset className="question" disabled={!app.state!.mine}>
      <legend>{says}</legend>
      {answers.map((answer, i) => (
        <button key={answer} type="button" onClick={() => pick(i)}>
          {answer}
        </button>
      ))}
      {isWhen && !isOwn && (
        <>
          <button type="button" onClick={() => ask(true)}>
            Another time
          </button>
          <button type="button" onClick={() => app.tell(ANY_TIME, says)}>
            You pick
          </button>
        </>
      )}
      {isWhen && isOwn && (
        <Tell app={app} tell={(text) => app.tell(text, says)} act="Answer" label={says} hint="3 to 4 pm" />
      )}
    </fieldset>
  );
}

type SteerProps = {
  app: DayApp;
  takeBack?(wish: string): void;
  /** says whether it got there. Not there while they work */
  tell?: ((text: string) => Promise<boolean>) | undefined;
  /** what they are working on, in your own words */
  said?: string | undefined;
};
/** One field for all eight. What you asked for so far stands in it, and one tap takes it back. */
export function Steer({ app, takeBack = app.takeBack, tell, said }: SteerProps) {
  const [text, write] = useState("");
  const [problem, warn] = useState<string | null>(null);
  const { day, mine } = app.state!;
  const { wishes = [] } = day;
  if (!mine || (!wishes.length && !tell && !said)) return null;
  const tags = !!wishes.length && (
    <div className="wishes" role="group" aria-label="What you asked of every plan">
      {wishes.map(({ key, says }) => (
        <button
          key={key}
          type="button"
          className="wish"
          aria-label={`Take back: ${says}`}
          onClick={() => takeBack(key)}
        >
          {says}
          <span aria-hidden="true">×</span>
        </button>
      ))}
    </div>
  );
  if (!tell)
    return (
      <div className="steer">
        {said && (
          <p className="said">
            <q>{said}</q>
            <small>All eight are on it</small>
          </p>
        )}
        {tags}
      </div>
    );
  const send = async (says: string) => {
    write("");
    // Refused, so they need not write it all again.
    if (!(await tell(says))) write((now) => now || says);
  };
  return (
    <form
      className="steer asking"
      onSubmit={(event) => {
        event.preventDefault();
        if (text.trim()) void send(text.trim());
      }}
    >
      {tags}
      {app.hears && <Mic heard={write} tell={warn} />}
      <input
        value={text}
        onChange={(event) => write(event.target.value)}
        aria-label="Tell all eight planners"
        placeholder={wishes.length ? "Anything else?" : hintFor(app)}
        maxLength={280}
        enterKeyHint="send"
      />
      <button type="submit" className="send" disabled={!text.trim()}>
        Tell all eight
      </button>
      <Notice says={problem} close={() => warn(null)} />
    </form>
  );
}

/** With a name and an hour of this very day, so that what we suggest is worth saying. */
function hintFor(app: DayApp): string {
  const { day } = app.state!;
  const plans = JSON.stringify((app.plans ?? []).map(({ letters }) => letters.map(({ to }) => to)));
  const helper = day.people.find(
    (one) => one.role === "adult" && !isCrowd(one) && plans.includes(`"${one.key}"`),
  );
  if (!helper) return "Home by 5. No driving.";
  const without = `Not ${inside(nameOf(day, helper.key))}.`;
  // On a phone there is room for about this much, and half a hint is none.
  return without.length > 10 ? without : `${without} Home by ${clock(17 * 60).split(" ")[0]}.`;
}

/** Two things that nobody can move, and only one of you. No plan solves that, so we don't look for one. */
export function Choose({ app, onward }: { app: DayApp; onward(done: unknown): void }) {
  const { day, choice } = app.state!;
  const things = day.things.filter(({ key }) => choice!.things.includes(key));
  // Whoever they meet today could fetch the child, if they say so. That comes before missing it.
  const helpers = day.people.flatMap(({ key, name }) => {
    const thing = things.find((one) => needsTrust(day, one.key, key));
    return thing ? [{ key, name, thing: thing.key }] : [];
  });
  // One thing in the way of one that can't move: you go all the same, and miss the beginning.
  const late =
    things.length === 1
      ? arriveLate(day, things[0]!.key)?.things.find(({ key }) => key === things[0]!.key)
      : null;
  const friend = useMemo(() => !!openingOf(day)?.friend, [day]);
  // Not the only thing of a day, when somebody has to do it all the same: nothing would be left to plan.
  const others = things.filter(({ key }) => leaveOut(day, [key]).things.length);
  return (
    <Asks>
      <p className="own">{ALONE}</p>
      <p>{choice!.says}</p>
      <div className="acts">
        {helpers.slice(0, 2).map(({ key, name, thing }) => (
          <button key={key} type="button" className="go" onClick={() => onward(app.letHelp(thing, key))}>
            {name} can do it
          </button>
        ))}
        {friend && (
          <button
            type="button"
            className={helpers.length ? "secondary" : "go"}
            onClick={() => onward(app.bringFriend())}
          >
            A friend can
          </button>
        )}
        {late && (
          <button type="button" className="go" onClick={() => onward(app.goLate(late.key))}>
            Go late, at {clock(late.start)}
          </button>
        )}
        {others.map((thing) => (
          <button
            key={thing.key}
            type="button"
            className="secondary"
            onClick={() => onward(app.giveUp(thing.key))}
          >
            {leaveOut(day, [thing.key]).things.some(({ key }) => key === thing.key)
              ? `Miss ${nameThing(thing)}`
              : `I’ll see to ${nameThing(thing)}`}
          </button>
        ))}
      </div>
    </Asks>
  );
}
