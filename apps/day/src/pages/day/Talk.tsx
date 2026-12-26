import { useEffect, useRef, useState } from "react";

/** The lines our toy people can say, word for word as in the recording. The sample days only. */
const LINES = {
  school: "Hello, it’s Leo’s school. I’m afraid Leo has a fever. Can you come and get him?",
  "dad-no": "Oh, I’m so sorry. I can’t. I’m stuck here until later.",
  "dad-yes": "Of course I can! Leave it with me.",
  "jo-no": "Oh no. I really can’t today. I’m so sorry.",
  "jo-yes": "Yes, of course. Don’t worry about it.",
  "maya-no": "Ah, sorry! I can’t get away today.",
  "maya-yes": "Sure. I’ve got this. Go!",
  "noor-no": "Ah, I really can’t today. I’m so sorry.",
  "noor-yes": "Of course! Don’t worry about a thing.",
  "sam-no": "Oh, sorry. I’m swamped today.",
  "sam-yes": "Sure! The dog will love it.",
  "omar-no": "Sorry, I can’t. Not today.",
  "omar-yes": "Yeah, no problem. I’ve got you.",
  "lena-no": "Oh, I’m sorry. I can’t cover today.",
  "lena-yes": "Sure, I’ll cover for you. Don’t worry.",
  "mum-no": "Oh, love, I can’t today. I’m sorry.",
  "mum-yes": "Of course, love. Leave it with me.",
  "kit-no": "Argh, I can’t! Sorry, sorry.",
  "kit-yes": "Yes! No problem at all.",
} as const;
export type Line = keyof typeof LINES;
export const wordsOf = (line: Line) => LINES[line];
/** Only for whoever is asked to help. A no to another day for the birthday is something else to say. */
export function lineOf(sample: string | undefined, to: string, yes: boolean, helps: boolean): Line | null {
  const line = `${to}-${yes ? "yes" : "no"}`;
  return sample && (helps || yes) && line in LINES ? (line as Line) : null;
}

// As a whole and not in pieces: Safari plays no film from a server that cannot send it in pieces.
const films = new Map<Line, Promise<string>>();
export function fetchLine(line: Line): Promise<string> {
  const film =
    films.get(line) ??
    fetch(`/talk/${line}.mp4`)
      .then((got) => (got.ok ? got.blob() : Promise.reject(new Error("no film"))))
      .then((blob) => URL.createObjectURL(blob));
  films.set(line, film);
  film.catch(() => films.delete(line));
  return film;
}

const isCalm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
/** Time to read a line when nobody says it. */
const READ_MS = 3400;
/** A film that is not here by now stays out of it: nobody waits for a picture in the middle of a story. */
const LATE_MS = 2500;
const late = () => new Promise<never>((_, no) => setTimeout(() => no(new Error("late")), LATE_MS));

/** Somebody says one line. The words stand under them, so it also works without sound, and without the film. */
export function Talk({ line, done }: { line: Line; done(): void }) {
  const film = useRef<HTMLVideoElement>(null);
  const [quiet, hush] = useState(false);
  const end = useRef(done);
  useEffect(() => void (end.current = done));
  useEffect(() => {
    let gone = false;
    let wait: ReturnType<typeof setTimeout> | undefined;
    const read = () => void (gone || (wait = setTimeout(() => end.current(), READ_MS)));
    if (isCalm()) read();
    else
      Promise.race([fetchLine(line), late()])
        .then(async (src) => {
          const node = film.current;
          if (gone || !node) return;
          node.src = src;
          try {
            await node.play();
          } catch {
            // No sound before the first tap. The words are there, and one tap brings the voice.
            if (gone) return;
            node.muted = true;
            hush(true);
            await node.play();
          }
        })
        .catch(read);
    return () => {
      gone = true;
      clearTimeout(wait);
    };
  }, [line]);
  return (
    <figure className="talk">
      <div>
        <video ref={film} poster={`/talk/${line}.webp`} playsInline onEnded={() => end.current()} />
        {quiet && (
          <button
            type="button"
            className="secondary"
            onClick={() => {
              const node = film.current!;
              node.muted = false;
              node.currentTime = 0;
              hush(false);
            }}
          >
            Hear it
          </button>
        )}
      </div>
      <figcaption>{LINES[line]}</figcaption>
    </figure>
  );
}
