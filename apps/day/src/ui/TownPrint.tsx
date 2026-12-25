import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { Stage, type View } from "../town/stage";
import { usePress } from "../town/Legacy";

type Props = {
  /** the same id in another place on the page is the same print: it glides there */
  id: string;
  view: View;
  /** what a person who cannot see the picture should know */
  label: string;
  ink?: string;
  full?: number;
  density?: number;
  fade?: number;
  order?: number;
  wait?: number;
  from?: string;
  className?: string;
  children?: ReactNode;
};

/** A place on the page where one town is printed. Whatever is inside lies on top of it. */
export function TownPrint({ id, view, label, className = "", children, ...look }: Props) {
  const { ink = "#1d2a78", full = 1, density = 1, fade = 0, order = 0, wait = 0, from } = look;
  const press = usePress();
  const slot = useRef<HTMLDivElement>(null);
  const first = useRef(view);
  first.current = view;

  useLayoutEffect(() => {
    if (!press || !slot.current) return;
    const stage = press.prints.get(id)?.stage ?? new Stage(first.current);
    press.place(id, { slot: slot.current, stage, ink, full, density, fade, order, wait, from });
  }, [press, id, ink, full, density, fade, order, wait, from]);
  useLayoutEffect(() => (press ? () => press.lift(id) : undefined), [press, id]);
  useEffect(() => press?.prints.get(id)?.stage.show(view), [press, id, view]);

  return (
    <div ref={slot} className={`print ${className}`}>
      <p className="unseen">{label}</p>
      {children}
    </div>
  );
}
