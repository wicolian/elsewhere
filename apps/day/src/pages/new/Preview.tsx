import { clock, problems, type Day } from "day-rules";
import { useMemo } from "react";
import { bounds, Strip } from "../../land";

/** Every tick and building belongs to the day the reader actually found. */
export function Preview({ day, open }: { day: Day; open: number }) {
  const { start, end } = bounds([day]);
  const times = Array.from({ length: (end - start) / 60 + 1 }, (_, i) => start + i * 60);
  const { found, broken } = useMemo(() => {
    const found = problems(day);
    return { found, broken: new Set(found.flatMap((p) => p.things)) };
  }, [day]);
  const n = day.things.length,
    // While a part of the words is not understood, nobody can say how many there are.
    events = `${n === 1 ? "1 event" : `${n} events`}${open ? ` so far, ${open} more to sort out` : ""}`;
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
          {n ? `${events}${open ? "" : " so far"}.` : "Your day will appear here as you type."}
        </span>
        {n > 0 && (
          <details>
            <summary>
              {events}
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
