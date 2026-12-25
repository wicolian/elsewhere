import { useEffect, useRef } from "react";

/** Days to try with. Each one is typed for you, as if you did it yourself. */
export const EXAMPLES = [
  {
    name: "A parent",
    says: "9 standup, 11 dentist, lunch with Sam at 1, pick up Leo from school at 3, dinner with mum at 7. The school just called, Leo has a fever.",
  },
  {
    name: "A student",
    says: "Lecture at 10, lab from 12 to 2, shift at the cafe 3 to 6, study group with Ana at 6:30. My bike got a flat tyre.",
  },
  {
    name: "A manager",
    says: "9:30 team sync, 11 interview with Priya, 1pm client demo, 3 one to one with Jo, 6 flight to Lisbon. The client demo moved to 3.",
  },
];

const TAKES_MS = 1900;

/** Writes a text letter by letter. Anything else that happens to the box stops it. */
export function useTyping(write: (text: string) => void) {
  const running = useRef(0);
  const stop = () => cancelAnimationFrame(running.current);
  useEffect(() => stop, []);
  const type = (text: string) => {
    stop();
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return write(text);
    const began = performance.now();
    const step = (now: number) => {
      const letters = Math.ceil((Math.min(1, (now - began) / TAKES_MS) || 0) * text.length);
      write(text.slice(0, letters));
      if (letters < text.length) running.current = requestAnimationFrame(step);
    };
    running.current = requestAnimationFrame(step);
  };
  return { type, stop };
}
