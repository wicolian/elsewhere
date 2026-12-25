import { clock, SAMPLES, type Day } from "day-rules";
import { useMemo } from "react";
import type { api } from "../../../convex/_generated/api";
import { arrange, Canvas, draw } from "../../land";

export type Letter = typeof api.replies.view._returnType;
export type Part = Letter["things"][number];

// A link only opens the events it concerns. Keep the rest of the day out of this scene.
export const actorOf = ({ sample, to }: Letter) =>
  sample ? SAMPLES.flatMap((one) => one.day.people).find((p) => p.name === to) : undefined;
function dayOf(letter: Letter): Day {
  const { to, things } = letter;
  const actor = actorOf(letter);
  return {
    minute: Math.min(1440, ...things.map((t) => t.start)),
    travel: 0,
    wrong: null,
    blocks: [],
    people: [{ key: "you", name: to, role: "you", side: "home", ink: actor?.ink ?? 0 }],
    things: things.map(({ key, title, place, where, state, start, end, yours, needsYou }) => ({
      key,
      title,
      place,
      where,
      state,
      start,
      end,
      doer: yours ? "you" : "them",
      with: !yours && needsYou ? ["you"] : [],
      weight: 2,
      firm: [],
      light: false,
      stuck: null,
    })),
  };
}

export function Hours({ part }: { part: Part }) {
  return part.state === "on" ? (
    <time>
      {clock(part.start)} to {clock(part.end)}
    </time>
  ) : (
    <span>{part.state === "later" ? "Another day" : "Off"}</span>
  );
}

export function TheirPart({ letter, cant }: { letter: Letter; cant: string[] | null }) {
  const day = useMemo(() => dayOf(letter), [letter]);
  const span = useMemo(
    () => ({
      start: Math.min(...day.things.map((t) => t.start)) - 36,
      end: Math.max(...day.things.map((t) => t.start)) + 36,
    }),
    [day],
  );
  if (!day.things.length) return null;
  return (
    <div className="their-part">
      <Canvas
        className="reply-scene"
        paint={({ width, height, brush }) => {
          const w = width * 0.875;
          const u = Math.min(w / Math.max(7.2, day.things.length * 1.5), height * 0.226);
          const land = { x: width / 2, y: height * 0.58, w, u, angle: 0 };
          const model = arrange(land, day, { span, ghosts: true, broken: new Set(cant) });
          draw(brush, { model, land, progress: 1, breakage: 1, flood: 1, clock: day.minute, onWalk: false });
          return false;
        }}
      />
      {!cant && (
        <ul aria-label="Your part of the day">
          {letter.things
            .toSorted((a, b) => a.start - b.start)
            .map((part) => (
              <li key={part.key}>
                <span>
                  <b>{part.title}</b>
                  {part.state === "on" && part.where !== part.title && <small>{part.where}</small>}
                </span>
                <Hours part={part} />
              </li>
            ))}
        </ul>
      )}
    </div>
  );
}
