/** What a planner is saying right now, and for how many seconds. */
export type Saying = { says: string; lasts: number } | null;
/** As long as they take for a letter in their films. */
const LETTER_S = 0.075;
export const timeFor = (says: string) => says.length * LETTER_S;

/**
 * The words of somebody who speaks. While they do, each comes up as they say it, like Dad's. Otherwise they are simply there:
 * with the sound off nothing is lost. `lasts` null: nobody is speaking.
 */
export function Words({ says, lasts }: { says: string; lasts: number | null }) {
  if (lasts === null) return says;
  const seconds = Number.isFinite(lasts) ? lasts : timeFor(says);
  let gone = 0;
  return (
    <>
      <span className="unseen">{says}</span>
      <span className="spoken" aria-hidden="true" key={says}>
        {says.split(" ").map((word, i) => {
          const delay = (seconds * gone) / says.length;
          gone += word.length + 1;
          return (
            <span key={i} style={{ animationDelay: `${delay.toFixed(2)}s` }}>
              {word}{" "}
            </span>
          );
        })}
      </span>
    </>
  );
}
