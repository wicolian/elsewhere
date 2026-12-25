import { useMutation } from "convex/react";
import { list } from "day-rules";
import { useState } from "react";
import { api } from "../../../convex/_generated/api";
import type { Brought, Due } from "../../live/calendar";
import type { OwnCalendar } from "../../live/types";

const LINES = 3;

/** Whether the calendar and the day say different things, or did until you pressed the button. */
export const hasNews = ({ changes, waiting, byHand, written }: Due) =>
  changes.length + waiting.length + byHand.length + written > 0;

/** Your calendar, among the people who have to hear about it. It hears nothing until you press the button. */
export function YourCalendar({ calendar }: { calendar: OwnCalendar }) {
  const { changes, waiting, byHand, written, writing } = calendar.due;
  const [left, setLeft] = useState<string[]>([]);
  const [pressed, setPressed] = useState(false);
  const [all, setAll] = useState(false);
  const busy = pressed || writing;
  const press = async (act: () => Promise<string[]>) => {
    setPressed(true);
    setLeft(await act());
    setPressed(false);
  };
  const says = [...new Set([...left, ...[...changes, ...byHand, ...waiting].map((one) => one.says)])];
  const shown = all ? says : says.slice(0, LINES);
  return (
    <li className={`calendar ${changes.length ? "" : "yes"}`}>
      <b>Your calendar</b>
      <span className="stand" role="status">
        {busy
          ? "Changing it"
          : changes.length
            ? "Still the old day"
            : byHand.length
              ? "Yours to do"
              : waiting.length
                ? "Waiting"
                : "Up to date"}
      </span>
      {shown.length > 0 && (
        <ul>
          {shown.map((one) => (
            <li key={one}>{one}</li>
          ))}
        </ul>
      )}
      <span className="ways-on">
        {says.length > shown.length && (
          <button type="button" className="quiet" onClick={() => setAll(true)}>
            {says.length - shown.length} more
          </button>
        )}
        {changes.length > 0 && (
          <button
            type="button"
            className="go small"
            disabled={busy}
            onClick={() => void press(calendar.write)}
          >
            Change my calendar
          </button>
        )}
        {written > 0 && (
          <button
            type="button"
            className="quiet"
            disabled={busy}
            onClick={() => void press(calendar.putBack)}
          >
            Put it back
          </button>
        )}
      </span>
    </li>
  );
}

/** Right after a day came out of a calendar: what stayed behind, and who was in it that you don't keep yet. */
export function CameAlong({ brought: { left, offers } }: { brought: Brought }) {
  const save = useMutation(api.account.savePerson);
  const [kept, setKept] = useState<"no" | "saving" | "yes">("no");
  const names = list(offers.map(({ name }) => name));
  const keep = async () => {
    setKept("saving");
    const all = await Promise.allSettled(
      offers.map(({ name, email }) => save({ name, role: "adult", email })),
    );
    setKept(all.some(({ status }) => status === "rejected") ? "no" : "yes");
  };
  return (
    <>
      {left.length > 0 && <p className="left">{left.slice(0, LINES).join(" ")}</p>}
      {offers.length > 0 && (
        <p className="left">
          {kept === "yes" ? (
            `${names} ${offers.length === 1 ? "is" : "are"} in your people now.`
          ) : (
            <>
              You don't keep {names} yet, so we could not send them anything.{" "}
              <button
                type="button"
                className="quiet"
                disabled={kept === "saving"}
                onClick={() => void keep()}
              >
                Keep {offers.length === 1 ? "them" : `all ${offers.length}`}
              </button>
            </>
          )}
        </p>
      )}
    </>
  );
}
