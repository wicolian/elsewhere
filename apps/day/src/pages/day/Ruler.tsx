import { clock } from "day-rules";
import { hourPos, type Land, type Span } from "../../land";

type Props = { land: Land; span: Span; minute?: number; walk?(at: number): void; table?: boolean };
export function Ruler({ land, span, minute, walk, table }: Props) {
  const vertical = !!land.angle;
  const from = hourPos(land, span, span.start);
  const length = land.w - 2 * from;
  const hours = (span.end - span.start) / 60;
  const step = length / hours < 46 ? 2 : 1;
  const at = (t: number) => ({ [vertical ? "top" : "left"]: (t * 100) / hours + "%" });
  const style = vertical
    ? { height: length, top: from, left: land.x - land.u * 1.53 }
    : { width: length, top: table ? 0 : land.y + land.u * 1.55, left: from };
  return (
    <div className={"ruler" + (vertical ? " vertical" : "") + (table ? " across" : "")} style={style}>
      {Array.from({ length: hours * 4 + 1 }, (_, i) => {
        const m = span.start + i * 15;
        const label = clock(m);
        const exact = !vertical && (i === 0 || i === hours * 4 || m === 720);
        return (
          <span aria-hidden="true" className={i % 4 ? "" : "hour"} key={i} style={at(i / 4)}>
            {i % (4 * step) === 0 && (
              <b>{exact ? label : label === "noon" || label === "midnight" ? "12" : label.split(" ")[0]}</b>
            )}
          </span>
        );
      })}
      {minute !== undefined && walk && (
        <>
          <output style={at((minute - span.start) / 60)}>{clock(minute)}</output>
          <input
            type="range"
            aria-label="Walk through this day"
            aria-valuetext={clock(minute)}
            min={span.start}
            max={span.end}
            step="5"
            value={minute}
            onChange={(e) => walk(+e.currentTarget.value)}
          />
        </>
      )}
    </div>
  );
}
