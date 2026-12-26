import { leaveOut, needsTrust, type Day, type Opening } from "day-rules";
import { useState, type ReactNode } from "react";
import { ALONE, ASKS } from "../../../convex/talk/stuck";
import { useVoice } from "../../live/speech/useVoice";
import type { DayApp } from "../../live/types";
import { OnFilm } from "./Crew";
import { Tell } from "./Dock";
import "./stuck.css";

type AsksProps = { hear?: (() => Promise<ArrayBuffer>) | undefined; children: ReactNode };
/** A planner that needs you: its face, what it says, and what you can answer. */
export function Asks({ hear, children }: AsksProps) {
  const voice = useVoice();
  const [isMoving, move] = useState(true);
  return (
    <section className="stuck" aria-label="A planner asks you something">
      <figure>
        <OnFilm
          of={ASKS}
          does={voice.state === "saying" ? "talk" : isMoving ? "nod" : null}
          ended={() => move(false)}
          voice={voice}
        />
        {hear && (
          <button
            type="button"
            className="secondary"
            onClick={() => {
              if (voice.state) return voice.hush();
              voice.ready();
              // The words are on the screen. A voice that does not come is no trouble.
              voice.say(hear).catch(() => {});
            }}
          >
            {voice.state ? "Stop" : "Hear it"}
          </button>
        )}
      </figure>
      <div className="asks">{children}</div>
    </section>
  );
}

type Props = {
  app: DayApp;
  day: Day;
  opening: Opening;
  /** in your own words, to all eight */
  help(text: string): Promise<boolean>;
  /** plan the day without these */
  without(things: string[]): void;
  letHelp(thing: string, who: string): void;
  friendHelps(): void;
};
/** No plan saves the whole day. This is the one thing in the way, and every answer here has been tried: with it there is a plan. */
export function Stuck({ app, day, opening, help, without, letHelp, friendHelps }: Props) {
  const { things, why, friend, asks, must } = opening;
  const aloud = app.talk?.aloud;
  const isMine = app.state!.mine;
  // The only thing of the day, and somebody has to do it: without it there is nothing left to plan.
  const isAll = !leaveOut(day, things).things.length;
  const met = day.people.find(({ key }) => things.length === 1 && needsTrust(day, things[0]!, key));
  return (
    <Asks hear={aloud ? () => aloud(ASKS, "stuck") : undefined}>
      <p className="own">{ALONE}</p>
      <p>{why}</p>
      <h2>{asks}</h2>
      {isMine && (
        <div className="acts">
          {met && (
            <button type="button" className="go" onClick={() => letHelp(things[0]!, met.key)}>
              {met.name} can
            </button>
          )}
          {friend && (
            <button type="button" className={met ? "secondary" : "go"} onClick={() => friendHelps()}>
              A friend can
            </button>
          )}
          {!isAll && (
            <button type="button" className={friend ? "secondary" : "go"} onClick={() => without(things)}>
              {must ? "I’ll see to it myself" : `Plan without ${things.length > 1 ? "them" : "it"}`}
            </button>
          )}
        </div>
      )}
      {isMine && (
        <Tell
          app={app}
          tell={help}
          act="Say it"
          label="Another way, in your own words"
          hint={friend ? "My sister can, after 2" : "There is another one in town"}
        />
      )}
    </Asks>
  );
}
