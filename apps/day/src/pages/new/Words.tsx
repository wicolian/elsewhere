import { useId, type ReactNode, type Ref } from "react";

/** A piece of what somebody wrote, and what we made of it. */
export type Mark = { from: number; to: number; is: "thing" | "wrong" | "unsure" };

type Props = {
  text: string;
  disabled?: boolean;
  marks: Mark[];
  write(text: string): void;
  /** Ctrl or Cmd with Enter, as in every other box you write in */
  done(): void;
  box: Ref<HTMLTextAreaElement>;
  /** said out loud under the box, and read out to people who can't see the marks */
  children?: ReactNode;
};

/**
 * A text box that underlines what it understood. A browser can't style a part of a text box, so the marks are in a copy
 * of the text that lies under it with the same letters in the same places. The copy also makes the box as tall as it is.
 */
export function Words({ text, marks, write, done, box, disabled, children }: Props) {
  const about = useId();
  return (
    <>
      <div className="dictation">
        <p className="marks" aria-hidden="true">
          {pieces(text, marks).map(({ from, words, is }) =>
            is ? (
              <mark key={from} className={is}>
                {words}
              </mark>
            ) : (
              words
            ),
          )}
          {"\n"}
        </p>
        <textarea
          ref={box}
          disabled={disabled}
          value={text}
          maxLength={1200}
          autoFocus
          spellCheck={false}
          aria-label="Your day, in your own words"
          aria-describedby={about}
          placeholder="9 standup, 11 dentist, lunch with Sam at 1, pick up Leo from school at 3"
          onChange={(event) => write(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && (event.metaKey || event.ctrlKey) && !event.nativeEvent.isComposing) {
              event.preventDefault();
              done();
            }
          }}
        />
      </div>
      <div id={about} className="unclear" aria-live="polite">
        {children}
      </div>
    </>
  );
}

type Piece = { from: number; words: string; is: Mark["is"] | null };

/** The text cut at every mark. Where two marks lie over each other, the first one wins. */
export function pieces(text: string, marks: Mark[]): Piece[] {
  const all: Piece[] = [];
  let at = 0;
  for (const { from, to, is } of [...marks].sort((a, b) => a.from - b.from)) {
    const start = Math.max(from, at);
    if (to <= start || start >= text.length) continue;
    if (start > at) all.push({ from: at, words: text.slice(at, start), is: null });
    all.push({ from: start, words: text.slice(start, to), is });
    at = Math.min(to, text.length);
  }
  if (at < text.length) all.push({ from: at, words: text.slice(at), is: null });
  return all;
}
