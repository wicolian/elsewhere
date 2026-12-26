import type { WhatFor } from "day-rules";

type Props = { ask: WhatFor; disabled: boolean; answer(words: string): void };

/** It went wrong, and nothing in the day minds. One tap says what it is about, and stands in the box like the rest. */
export const Ask = ({ ask, disabled, answer }: Props) => (
  <fieldset className="what-for" disabled={disabled}>
    <legend>{ask.says}</legend>
    {ask.answers.map(({ says, words }) => (
      <button key={says} type="button" className="secondary" onClick={() => answer(words)}>
        {says}
      </button>
    ))}
  </fieldset>
);
