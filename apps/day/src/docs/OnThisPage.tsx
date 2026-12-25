import { useEffect, useState } from "react";
import type { Section } from "./build/sections";

/** Fewer parts than this fit on a screen or two, and need no list. */
const LONG = 2;

export function OnThisPage({ sections }: { sections: Section[] }) {
  const parts = sections.filter(({ depth }) => depth === 2);
  const reading = useReading(parts);
  if (parts.length < LONG) return null;
  return (
    <aside className="on-this-page">
      <nav aria-label="On this page">
        <h2>On this page</h2>
        <ul>
          {parts.map(({ id, title }) => (
            <li key={id}>
              <a href={`#${id}`} aria-current={id === reading ? "true" : undefined}>
                {title}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </aside>
  );
}

/** The part whose heading went past the top of the screen last. */
function useReading(parts: Section[]) {
  const [reading, setReading] = useState<string | null>(null);
  useEffect(() => {
    const look = () => {
      const line = innerHeight / 4;
      const passed = parts.filter(
        ({ id }) => (document.getElementById(id)?.getBoundingClientRect().top ?? Infinity) < line,
      );
      const atEnd = innerHeight + scrollY >= document.documentElement.scrollHeight - 2;
      setReading((atEnd ? parts : passed).at(-1)?.id ?? null);
    };
    look();
    addEventListener("scroll", look, { passive: true });
    return () => removeEventListener("scroll", look);
    // The parts of a page never change while it is open.
  }, []);
  return reading;
}
