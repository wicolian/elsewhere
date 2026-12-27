import { useEffect, useRef, useState } from "react";
import type { DayState } from "../../live/types";
import { Face } from "./Care";
import { friendsIn, isFever, saved, type Friend } from "./friends";
import { Song } from "./Song";
import { fetchLine, wordsOf } from "./Talk";
import "./ending.css";

/** How a sample day ends: with whoever said yes, in their own words, and a song from Dad. One of them speaks at a time. */
export default function Ending({ state: { day, letters, sample } }: { state: DayState }) {
  const [on, turn] = useState<string | null>(null);
  const stop = useRef<() => void>(undefined);
  const begin = (who: string, quiet: () => void) => {
    stop.current?.();
    stop.current = quiet;
    turn(who);
  };
  const end = () => {
    stop.current = undefined;
    turn(null);
  };
  const friends = friendsIn(day, letters, sample!.key);
  const [first] = friends.filter(({ helps }) => helps);
  const others = friends.filter((one) => one !== first);
  const isSung = isFever(day, sample!.key);
  if (!friends.length && !isSung) return null;
  const line = (one: Friend) => ({
    ...{ one, isOn: on === one.person.key, end },
    begin: (quiet: () => void) => begin(one.person.key, quiet),
  });
  const said = letters.findLast(({ to, asks }) => asks && to === "dad")?.state;
  return (
    <section className="ending" aria-label="Who helps">
      {(first || others.length > 0) && (
        <div className="friends">
          {first && (
            <figure className="friend first">
              <Portrait {...line(first)} />
              <figcaption>
                {first.said && <blockquote>“{first.said}”</blockquote>}
                <p>
                  {asOne(first.does)} {asOne(saved(day, sample!.key) ?? "")}
                </p>
              </figcaption>
            </figure>
          )}
          {others.map((one) => (
            <figure className="friend" key={one.person.key}>
              <Portrait {...line(one)} />
              <figcaption>
                <b>{one.person.name} said yes</b>
                <p>{asOne(one.does)}</p>
              </figcaption>
            </figure>
          ))}
        </div>
      )}
      {isSung && (
        <Song
          isOn={on === "song"}
          begin={(quiet) => begin("song", quiet)}
          end={end}
          says={said === "no" ? "He can’t come, but he can sing." : "A song to sleep by."}
        />
      )}
    </section>
  );
}

/** "7 pm" stays on one line. */
const asOne = (says: string) => says.replace(/(\d) (?=[ap]m\b)/g, "$1\u00a0");

type PortraitProps = { one: Friend; isOn: boolean; begin(stop: () => void): void; end(): void };
/** Their face. Tap it, and they say yes once more. */
function Portrait({ one: { person, film }, isOn, begin, end }: PortraitProps) {
  const node = useRef<HTMLVideoElement>(null);
  const [isLost, lose] = useState(false);
  // It plays right in the tap when it is here by then, as a phone wants it.
  useEffect(() => void (film && fetchLine(film).catch(() => {})), [film]);
  if (!film)
    return (
      <span className="portrait still">
        <Face ink={person.ink} />
      </span>
    );
  const play = async () => {
    const video = node.current!;
    let isOver = false;
    begin(() => {
      isOver = true;
      video.pause();
    });
    try {
      const src = await fetchLine(film);
      if (isOver) return;
      if (video.src !== src) video.src = src;
      video.currentTime = 0;
      await video.play();
    } catch {
      if (isOver) return;
      lose(true);
      end();
    }
  };
  return (
    <button
      type="button"
      className={"portrait" + (isOn ? " on" : "")}
      aria-label={isOn ? `Stop ${person.name}` : `Hear ${person.name} say: ${wordsOf(film)}`}
      disabled={isLost}
      onClick={() => {
        if (!isOn) return void play();
        node.current?.pause();
        end();
      }}
    >
      <img src={`/talk/${film}.webp`} alt="" width="480" height="480" />
      <video ref={node} playsInline preload="none" aria-hidden="true" onEnded={end} />
      {!isOn && !isLost && (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M8 5.500v13l11-6.500z" />
        </svg>
      )}
    </button>
  );
}
