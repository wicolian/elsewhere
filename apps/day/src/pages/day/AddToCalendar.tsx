import { useState } from "react";
import { calendarFile, yours } from "../../live/ics";
import type { DayState } from "../../live/types";
import { reached } from "../../site/count";
import { midnightOf } from "../../ui/when";

type Props = { state: DayState; look?: "secondary" | "quiet" };

/** The day as it is now, into whatever calendar this device has. No account needed, and nobody is asked anything. */
export function AddToCalendar({ state: { id, day, midnight }, look = "secondary" }: Props) {
  const [saved, save] = useState(false);
  if (!yours(day).length) return null;
  const add = () => {
    const file = new Blob([calendarFile(id || "day", day, midnight ?? midnightOf(0))], {
      type: "text/calendar;charset=utf-8",
    });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(file);
    link.download = "your-day.ics";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
    save(true);
    reached("added a day to a calendar");
  };
  return (
    <button type="button" className={look} aria-live="polite" onClick={add}>
      {saved ? "Open the file to add your day" : "Add to my calendar"}
    </button>
  );
}
