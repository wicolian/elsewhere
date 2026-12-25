import type { Clash } from "../../live/types";
type SettleProps = { clash: Clash; choice: string | undefined; choose(side: "reality" | "world"): void };

/** The real day moved on while this copy was open. You say which side counts. */
export function Settle({ clash, choice, choose }: SettleProps) {
  return (
    <fieldset className="settle">
      <legend>{clash.says}</legend>
      {(["reality", "world"] as const).map((side) => (
        <button key={side} type="button" aria-pressed={choice === side} onClick={() => choose(side)}>
          {side === "reality" ? "Your day," : "This plan,"} {clash[side]}
        </button>
      ))}
    </fieldset>
  );
}
