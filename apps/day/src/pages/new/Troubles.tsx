import type { Understood } from "../../live/understand";

type Props = {
  text: string;
  troubles: Understood["troubles"];
  disabled: boolean;
  /** puts the cursor on their words, to say it better */
  mend(trouble: Understood["troubles"][number]): void;
  remove(trouble: Understood["troubles"][number]): void;
};

/** Everything that went wrong, each on its own, so nobody wonders whether it was heard. */
export function Troubles({ text, troubles, disabled, mend, remove }: Props) {
  if (!troubles.length) return null;
  return (
    <ul className="troubles" aria-label="What went wrong">
      {troubles.map((one) => {
        const words = text.slice(one.from, one.to);
        return (
          <li key={one.from} className={one.acts ? undefined : "stays"}>
            <button type="button" className="words" disabled={disabled} onClick={() => mend(one)}>
              <b>{words}</b>
              <span>{one.does}</span>
            </button>
            <button
              type="button"
              className="remove"
              aria-label={`Remove: ${words}`}
              disabled={disabled}
              onClick={() => remove(one)}
            >
              <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
                <path
                  d="m3 3 10 10M13 3 3 13"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
              </svg>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
