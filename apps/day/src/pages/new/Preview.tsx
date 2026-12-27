import { clock, dueOf, problems, type Day, type Thing } from "day-rules";
import { useMemo, useState } from "react";
import { bounds, Strip } from "../../land";
import { LENGTHS, type Length } from "./edits";

const useProblems = (day: Day) => useMemo(() => problems(day), [day]);

/** Every tick and building belongs to the day the reader actually found. */
export function Town({ day }: { day: Day }) {
  const { start, end } = bounds([day]);
  const times = Array.from({ length: (end - start) / 60 + 1 }, (_, i) => start + i * 60);
  const found = useProblems(day);
  const broken = useMemo(() => new Set(found.flatMap((p) => p.things)), [found]);
  return (
    <div className="compose-town">
      <Strip day={day} broken={broken} className="reading-strip" />
      <div className="compose-ruler" aria-hidden="true">
        {times.map((time, i) => (
          <time key={time} className={time % 180 === 0 ? "major" : ""}>
            {i === 0 || i === times.length - 1 || time % 720 === 0 ? clock(time) : clock(time).split(" ")[0]}
          </time>
        ))}
      </div>
    </div>
  );
}

type Props = {
  day: Day;
  open: number;
  /** the rest of the words is read when the day is built */
  isLater?: boolean;
  lengths?: Record<string, Length>;
  disabled?: boolean;
  pick?(length: Length, says: string): void;
};

/** What the words became, one row for each thing. A length that is only a guess says so, and a tap changes it. */
export function Preview({ day, open, isLater = false, lengths = {}, disabled, pick }: Props) {
  // What a trouble does stands on its tag.
  const found = useProblems(day).filter(({ kind }) => kind !== "blocked" && kind !== "stuck");
  const [asked, setAsked] = useState<string | null>(null);
  // Nobody picks up a child who is home already.
  const things = day.things.filter(({ state }) => state !== "off"),
    n = things.length,
    // While a part of the words is not understood, nobody can say how many there are.
    events = `${n === 1 ? "1 event" : `${n} events`}${open ? ` so far, ${open} more to sort out` : isLater ? " so far" : ""}`;
  return (
    <div className="compose-preview">
      <span role="status" className="unseen">
        {n ? `${events}${open || isLater ? "" : " so far"}.` : "Your day will appear here as you type."}
      </span>
      {/* A list that is half wrong is worse than none: the town above still grows with what they type. */}
      {n > 0 && !isLater && (
        <details open>
          <summary>
            {events}
            {found.length > 0 && (
              <span> with {found.length === 1 ? "1 conflict" : `${found.length} conflicts`}</span>
            )}
          </summary>
          <ol>
            {things
              .toSorted((a, b) => a.start - b.start)
              .map((t) => {
                const length = lengths[t.key];
                return (
                  <li key={t.key}>
                    {length && pick ? (
                      <button
                        type="button"
                        className="row"
                        disabled={disabled}
                        aria-expanded={asked === t.key}
                        onClick={() => setAsked(asked === t.key ? null : t.key)}
                      >
                        <time>{dueOf(t) ?? span(t)}</time>
                        <b>{t.title}</b>
                        <span className="guess">{length.guessed ? "guessed" : "change"}</span>
                      </button>
                    ) : (
                      <div className="row">
                        <time>{dueOf(t) ?? span(t)}</time>
                        <b>{t.title}</b>
                      </div>
                    )}
                    {length && pick && asked === t.key && (
                      <div className="how-long" role="group" aria-label={`How long is ${t.title}?`}>
                        {LENGTHS.map(({ says, minutes }) => (
                          <button
                            key={says}
                            type="button"
                            disabled={disabled}
                            aria-pressed={t.end - t.start === minutes}
                            onClick={() => {
                              pick(length, says);
                              setAsked(null);
                            }}
                          >
                            {says}
                          </button>
                        ))}
                      </div>
                    )}
                  </li>
                );
              })}
          </ol>
          {found.map((p, i) => (
            <p key={i}>{p.says}</p>
          ))}
        </details>
      )}
      {isLater && <p className="later">Your words are read properly when you build your day.</p>}
    </div>
  );
}

/** "2:30 to 3:30 pm" */
function span({ start, end }: Thing): string {
  const [from, to] = [clock(start), clock(end)],
    [hour, half] = from.split(" ");
  return `${half && to.endsWith(half) ? hour : from} to ${to}`;
}
