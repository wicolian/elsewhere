import type { MouseEvent } from "react";

/** For a dialog: a tap next to it closes it. */
export const outside = (close: () => void) => (event: MouseEvent<HTMLDialogElement>) => {
  if (event.target !== event.currentTarget) return;
  const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect();
  const { clientX: x, clientY: y } = event;
  if (x < left || x > right || y < top || y > bottom) close();
};
