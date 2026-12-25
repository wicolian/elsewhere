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

export function Microphone() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
    >
      <rect x="9" y="2" width="6" height="13" rx="3" />
      <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v4m-3 0h6" />
    </svg>
  );
}
