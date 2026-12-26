import { problems } from "day-rules";
import { useEffect, useRef } from "react";
import type { Understood } from "../../live/understand";

/** Days to try with. Each one is typed for you, as if you did it yourself. */
export const EXAMPLES = [
  {
    name: "A parent",
    day: "9 standup, 11 dentist, lunch with Sam at 1, pick up Leo from school at 3, dinner with mum at 7.",
    broke: "The school just called, Leo has a fever.",
  },
  {
    name: "A student",
    day: "Lecture at 10, lab from 12 to 2, shift at the cafe 3 to 6, study group with Ana at 6:30.",
    broke: "My bike got a flat tyre.",
  },
  {
    name: "A manager",
    day: "9:30 team sync, 11 interview with Priya, 1pm client demo, 3 one to one with Jo, 6 flight to Lisbon.",
    broke: "The client demo moved to 3.",
  },
];

/** "Mia has a fever" needs a day with Mia in it. */
const ILL =
  /(\p{Lu}\p{L}+)(?:'s| is| has| got| has got)(?: \p{L}+)? (?:sick|ill|poorly|unwell|fever|temperature)\b/u;

/** A late train does nothing to a day that nobody takes a train on. */
const RIDE = /\b(?:train|bus|tram|coach|ferry)\b/i;

/** The made-up day that their own trouble does most to, to go before their words. Null when it does nothing to any. */
export function dayFor(trouble: string, read: (text: string) => Understood): string | null {
  const who = ILL.exec(trouble)?.[1],
    ride = RIDE.exec(trouble)?.[0].toLowerCase(),
    all = EXAMPLES.map(({ day }) => day),
    days = [
      ...(who ? [all[0]!.replace("Leo", who)] : []),
      ...(ride ? [`8:20am ${ride} to work, ${all[0]}`] : []),
      ...all,
    ];
  const hit = days.map((day) => {
    const { day: made, troubles } = read(`${day} ${trouble}`);
    return troubles.every(({ acts }) => acts) ? new Set(problems(made).flatMap((one) => one.things)).size : 0;
  });
  const most = Math.max(...hit);
  return most ? days[hit.indexOf(most)]! : null;
}

const TAKES_MS = 1900;

/** Writes a text letter by letter. Anything else that happens to the box stops it. */
export function useTyping(write: (text: string) => void) {
  const running = useRef(0);
  const stop = () => cancelAnimationFrame(running.current);
  useEffect(() => stop, []);
  /** `before`: what stands there already, and stays behind it. */
  const type = (text: string, before = "") => {
    stop();
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return write(text + before);
    const began = performance.now();
    const step = (now: number) => {
      const letters = Math.ceil((Math.min(1, (now - began) / TAKES_MS) || 0) * text.length);
      write(text.slice(0, letters) + before);
      if (letters < text.length) running.current = requestAnimationFrame(step);
    };
    running.current = requestAnimationFrame(step);
  };
  return { type, stop };
}
