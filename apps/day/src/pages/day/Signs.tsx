import { clock, dueOf, nameOf, type Thing } from "day-rules";
import { useRef, type PointerEvent } from "react";
import { clamp, type Model, place, hourPos } from "../../land/layout";
import { captions, difference, title } from "./captions";

export type Move = { key: string; minute: number };
type Props = {
  model: Model;
  drag?: Move;
  /** what still needs a yes, and whose */
  open?: ReadonlyMap<string, string> | undefined;
  setDrag(next?: Move): void;
  pick(t: Thing): void;
  move?(next: Move): void;
  /** Somebody drags where nothing can be dragged. */
  stays?(): void;
};

export function Signs({ model, drag, open, setDrag, pick, move, stays }: Props) {
  const { land, day, real, span } = model;
  const vertical = !!land.angle;
  const { gap, labels } = captions(model);
  const pointer = useRef<{ start: number; key: string; at: number; last?: Move }>(undefined);
  const moved = useRef(false);
  const axis = (e: PointerEvent) => (vertical ? e.clientY : e.clientX);
  /** Where a mouse went down on a building that stays. A finger there is scrolling. */
  const pulled = useRef<{ x: number; y: number }>(undefined);
  function slide(e: PointerEvent) {
    const from = pulled.current;
    if (from && Math.hypot(e.clientX - from.x, e.clientY - from.y) > 12) moved.current = true;
    const held = pointer.current;
    if (!held) return;
    const delta = axis(e) - held.start;
    if (Math.abs(delta) < 4 && !moved.current) return;
    moved.current = true;
    const minutes = (delta * (span.end - span.start)) / (land.w - land.u * 1.56);
    held.last = {
      key: held.key,
      minute: clamp(Math.round((held.at + minutes) / 5) * 5, span.start, span.end),
    };
    setDrag(held.last);
  }
  return (
    <>
      {labels.map(({ x, y, pin: p, pos }, i) => {
        const { t } = p;
        const active = drag?.key === t.key;
        const before = real?.things.find((a) => a.key === t.key);
        // On the day itself nothing is new, but whoever does something for you still does.
        const desc = real
          ? difference(day, t, before)
          : (t.state === "on" && open?.get(t.key)) || (t.doer === "you" ? "" : nameOf(day, t.doer));
        const canMove = move && t.state === "on" && !t.firm.includes("time");
        const when = active ? clock(drag.minute) : (dueOf(t) ?? clock(t.start));
        const moving = active ? place(land, hourPos(land, span, drag.minute)) : undefined;
        const dense = gap < 105;
        const space = Math.min(
          pos - (labels[i - 1]?.pos ?? -pos),
          (labels[i + 1]?.pos ?? 2 * land.w - pos) - pos,
        );
        const room = title(t).length > 14 ? Math.max(gap - 5, Math.min(258, 2 * space - gap - 4)) : gap - 5;
        const lower = dense ? i % 2 === 0 : p.height < land.u * 1.18 && p.depth >= -land.u * 0.1;
        const left = vertical ? land.x + land.u * 1.42 : moving ? clamp(moving.x, 60, land.w - 60) : pos;
        const top = vertical
          ? (moving?.y ?? pos) - 22
          : land.y - land.u * 2.14 - (dense ? (lower ? 0 : 77) : lower ? 0 : 33);
        const tx = vertical ? x + p.size * 0.43 : x;
        const ty = vertical ? y - p.height * 0.39 + p.drop : y - p.height - 7 + p.drop;
        const label =
          t.title + ", " + when + (desc ? ", " + desc : "") + (canMove ? ". Change it" : ". Details");
        return (
          <div
            key={t.key}
            className={
              "sign" + (p.bad ? " bad" : real && !p.paint ? " muted" : "") + (active ? " picked" : "")
            }
          >
            <svg width="100%" height="100%" className="leader" aria-hidden="true">
              <line
                x1={vertical ? left - 8 : left}
                y1={vertical ? top + 22 : top + 4}
                x2={tx}
                y2={ty}
                stroke="currentColor"
                opacity=".43"
              />
              <circle cx={tx} cy={ty} r={2} fill="currentColor" />
            </svg>
            <button
              className="tag"
              aria-label={label}
              style={{ left, top, width: vertical ? "auto" : dense ? Math.min(130, 2 * gap - 4) : room }}
              onClick={() => pick(t)}
            >
              <strong>{t.state === "on" ? title(t) : <s>{title(t)}</s>}</strong>
              <span>
                {t.state === "on" && when}
                {desc && <em className={t.state === "on" ? undefined : "only"}> {desc}</em>}
              </span>
            </button>
            <button
              type="button"
              aria-hidden="true"
              tabIndex={-1}
              className={"hit" + (canMove ? " movable" : "")}
              style={{
                left: x,
                top: y + p.drop - p.height * 0.45,
                width: Math.max(40, p.size * 0.97),
                height: Math.max(44, p.height),
              }}
              onPointerDown={(e) => {
                moved.current = false;
                if (stays && e.pointerType === "mouse") {
                  pulled.current = { x: e.clientX, y: e.clientY };
                  e.currentTarget.setPointerCapture(e.pointerId);
                }
                if (canMove) {
                  pointer.current = { start: axis(e), key: t.key, at: t.start };
                  e.currentTarget.setPointerCapture(e.pointerId);
                }
              }}
              onPointerMove={slide}
              onPointerUp={() => {
                if (pointer.current?.last) move?.(pointer.current.last);
                if (pulled.current && moved.current) stays?.();
                pulled.current = undefined;
                pointer.current = undefined;
                setDrag();
              }}
              onPointerCancel={() => {
                pulled.current = undefined;
                pointer.current = undefined;
                setDrag();
              }}
              onClick={() => {
                if (!moved.current) pick(t);
              }}
            />
          </div>
        );
      })}
    </>
  );
}
