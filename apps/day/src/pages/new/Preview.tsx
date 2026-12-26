import { clock, problems } from "day-rules";
import { useMemo } from "react";
import { bounds, Strip } from "../../land";
import type { Understood } from "../../live/understand";

/** Every tick and building belongs to the day the reader actually found. */
export function Preview({ day, missing }: Pick<Understood, "day" | "missing">) {
  const { start, end } = bounds([day]);
  const times = Array.from({ length: (end - start) / 60 + 1 }, (_, i) => start + i * 60);
  const { found, broken } = useMemo(() => {
    const found = problems(day);
    return { found, broken: new Set(found.flatMap((p) => p.things)) };
  }, [day]);
  const n = day.things.length;
  // They are still typing, and a reader may yet find more in it.
  const says = `${n === 1 ? "1 event" : `${n} events`} so far${missing ? `, ${missing} not clear yet` : ""}`;
  return (
    <figure className="compose-preview">
      <Strip day={day} broken={broken} className="reading-strip" />
      <div className="compose-ruler" aria-hidden="true">
        {times.map((time, i) => (
          <time key={time} className={time % 180 === 0 ? "major" : ""}>
            {i === 0 || i === times.length - 1 || time % 720 === 0 ? clock(time) : clock(time).split(" ")[0]}
          </time>
        ))}
      </div>
      <figcaption>
        <span role="status" className="unseen">
          {n ? `${says}.` : "Your day will appear here as you type."}
        </span>
        {n > 0 && (
          <details>
            <summary>
              {says}
              {found.length > 0 && (
                <span> with {found.length === 1 ? "1 conflict" : `${found.length} conflicts`}</span>
              )}
            </summary>
            <ol>
              {day.things
                .toSorted((a, b) => a.start - b.start)
                .map((t) => (
                  <li key={t.key}>
                    <time>{clock(t.start)}</time>
                    <b>{t.title}</b>
                  </li>
                ))}
            </ol>
            {found.map((p, i) => (
              <p key={i}>{p.says}</p>
            ))}
          </details>
        )}
      </figcaption>
    </figure>
  );
}
