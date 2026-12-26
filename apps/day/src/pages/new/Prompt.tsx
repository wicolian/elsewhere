import type { Understood } from "../../live/understand";

export function Prompt({ early, notes }: { early: boolean; notes: Understood["notes"] }) {
  if (early) return <p>Include a time, like “Lunch with Sam at 1”.</p>;
  const [first, ...rest] = notes;
  if (!first) return null;
  return (
    <>
      <p className={first.guess ? "guess" : undefined}>{first.says}</p>
      {rest.length > 0 && (
        <details>
          <summary>{rest.length} more</summary>
          {rest.map(({ says, guess }, i) => (
            <p key={i} className={guess ? "guess" : undefined}>
              {says}
            </p>
          ))}
        </details>
      )}
    </>
  );
}
