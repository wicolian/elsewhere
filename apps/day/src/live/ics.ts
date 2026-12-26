// A day as a file every calendar can open. Nothing goes through us: the browser writes it.
import type { Day, Thing } from "day-rules";

/** What is in your own day. What somebody else does for you is in theirs. */
export const yours = (day: Day): Thing[] =>
  day.things
    .filter((t) => t.state === "on" && (t.doer === "you" || t.with.includes("you")))
    .sort((a, b) => a.start - b.start);

/** `id` stays the same for a day, so that adding it again changes the events and does not double them. */
export function calendarFile(id: string, day: Day, midnight: number, now = Date.now()): string {
  const at = (minute: number) => {
    // By the clock on the wall, also on the day the clocks change.
    const time = new Date(midnight);
    time.setHours(0, minute, 0, 0);
    return stamp(time.getTime());
  };
  const events = yours(day).flatMap((t) => [
    "BEGIN:VEVENT",
    `UID:${id}-${t.key}@elsewhere.kelashik.in`,
    `DTSTAMP:${stamp(now)}`,
    `SEQUENCE:${Math.floor(now / 60_000) % 1_000_000}`,
    `DTSTART:${at(t.start)}`,
    `DTEND:${at(t.end)}`,
    `SUMMARY:${plain(t.title)}`,
    ...(t.where && t.where !== t.title && t.place !== "home" ? [`LOCATION:${plain(t.where)}`] : []),
    "END:VEVENT",
  ]);
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Elsewhere//Your day//EN", ...events];
  return [...lines, "END:VCALENDAR", ""].map(fold).join("\r\n");
}

const stamp = (ms: number) => new Date(ms).toISOString().replace(/[-:]|\.\d+/g, "");
const plain = (words: string) => words.replace(/[\\;,]/g, "\\$&").replace(/\r?\n/g, "\\n");

/** No line may be longer than 75 bytes. The rest goes on the next one, after a space. */
function fold(line: string): string {
  const out: string[] = [];
  let now = "";
  for (const letter of line) {
    if (new TextEncoder().encode(now + letter).length > 74) {
      out.push(now);
      now = "";
    }
    now += letter;
  }
  return [...out, now].join("\r\n ");
}
