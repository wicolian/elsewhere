import { clock, type Day } from "day-rules";
import { useEffect, useRef, type ReactNode } from "react";
import { usePress } from "../town/Legacy";

type Pin = { key: string; className?: string; words: ReactNode; onPick?: () => void; says?: string };
type Box = { x: number; y: number; w: number; h: number };

/** Words that hang above the buildings of a print, and the hours along its road. Two never overlap. */
export function Pins({ print, pins, hours = true }: { print: string; pins: Pin[]; hours?: boolean }) {
  const press = usePress();
  const home = useRef<HTMLDivElement>(null);
  const changed = useRef(true);
  changed.current = true;

  useEffect(() => {
    if (!press) return;
    let before = "";
    const settle = () => {
      const all = home.current;
      if (!all) return;
      const at = press.whereabouts(print);
      all.style.opacity = at ? "1" : "0";
      if (!at) return;
      const now = [...at.things.values(), ...at.hours.slice(0, 2).map((hour) => hour.at)]
        .map(([u, v]) => `${Math.round(u * at.width)},${Math.round(v * at.height)}`)
        .join(" ");
      if (now === before && !changed.current) return;
      before = now;
      changed.current = false;
      const signs: Box[] = [];
      const wanted = [...all.querySelectorAll<HTMLElement>("[data-thing]")].flatMap((el) => {
        const spot = at.things.get(el.dataset.thing!);
        return spot ? [{ el, x: spot[0] * at.width, y: spot[1] * at.height }] : [];
      });
      wanted.sort((a, b) => b.y - a.y);
      for (const { el, x, y } of wanted) {
        const [w, h] = [el.offsetWidth, el.offsetHeight];
        const above = { x: Math.max(4, Math.min(at.width - w - 4, x - w / 2)), y: y - h - 4, w, h };
        const box = clear(above, signs, -1) ?? clear({ ...above, y: Math.max(2, above.y) }, signs, 1)!;
        signs.push(box);
        el.style.transform = `translate(${Math.round(box.x)}px, ${Math.round(box.y)}px)`;
        // A word that had to move away keeps a string to its building.
        el.style.setProperty("--string", `${Math.max(0, Math.round(above.y - box.y))}px`);
        el.style.setProperty("--held", `${Math.round(Math.max(8, Math.min(w - 8, x - box.x)))}px`);
      }
      for (const el of all.querySelectorAll<HTMLElement>("[data-minute]")) {
        const hour = at.hours.find((one) => one.minute === Number(el.dataset.minute));
        if (!hour) {
          el.style.opacity = "0";
          continue;
        }
        const box = { x: hour.at[0] * at.width - 14, y: hour.at[1] * at.height - 9, w: 28, h: 18 };
        el.style.opacity = signs.some((sign) => touch(sign, box)) ? "0" : "1";
        el.style.transform = `translate(${Math.round(box.x)}px, ${Math.round(box.y)}px)`;
      }
    };
    press.afterFrame.add(settle);
    return () => void press.afterFrame.delete(settle);
  }, [press, print]);

  return (
    <div className="pins" ref={home}>
      {hours &&
        Array.from({ length: 30 }, (_, hour) => (
          <span key={hour} data-minute={hour * 60} className="hour" aria-hidden="true">
            {hour % 12 || 12}
          </span>
        ))}
      <ul>
        {pins.map(({ key, className = "", words, onPick, says }) => (
          <li key={key} data-thing={key} className={`pin ${className}`}>
            {onPick ? (
              <button type="button" onClick={onPick} aria-label={says}>
                {words}
              </button>
            ) : (
              words
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The nearest free place straight above (-1) or below (1). Null when that runs off the top. */
function clear(from: Box, signs: Box[], way: -1 | 1): Box | null {
  const box = { ...from };
  for (let other; (other = signs.find((sign) => touch(sign, box)));)
    box.y = way < 0 ? other.y - box.h - 3 : other.y + other.h + 3;
  return box.y < 2 ? null : box;
}

const touch = (a: Box, b: Box) =>
  a.x < b.x + b.w + 3 && b.x < a.x + a.w + 3 && a.y < b.y + b.h + 2 && b.y < a.y + a.h + 2;

/** One pin per thing that is still on, with its time. */
export function thingPins(day: Day, trouble: Set<string>, onPick?: (thing: string) => void): Pin[] {
  return day.things
    .filter((thing) => thing.end > day.minute)
    .map((thing) => {
      const time =
        thing.state === "on" ? clock(thing.start) : thing.state === "off" ? "Not today" : "Another day";
      return {
        key: thing.key,
        className: thing.state !== "on" ? "gone" : trouble.has(thing.key) ? "trouble" : "",
        words: (
          <>
            <b>{thing.title}</b> <span>{time}</span>
          </>
        ),
        onPick: onPick && (() => onPick(thing.key)),
        says: `${thing.title}, ${time}. Change it`,
      };
    });
}
