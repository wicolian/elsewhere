type Props = {
  /** They pressed the button before there was a day. */
  isAsked: boolean;
  disabled: boolean;
  /** Writes a day after their words that their trouble does something to. Not there when we know none. */
  makeUp?(): void;
};

/** They said what went wrong, and we don't know the day yet. That is all we ask, and what they said stays. */
export function More({ isAsked, disabled, makeUp }: Props) {
  return (
    <div className={isAsked ? "more-to-it asked" : "more-to-it"}>
      <p role="status">
        <b>Got it. What else is on that day?</b> Add it above, like “dinner with Sam at 7”.
      </p>
      {makeUp && (
        <button type="button" className="secondary" disabled={disabled} onClick={makeUp}>
          Try it on a made-up day
        </button>
      )}
    </div>
  );
}
