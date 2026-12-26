import { DADS_FACE } from "./Dad";
import type { Seen } from "./side";

/** Whoever carries something on a board has a face, and it is the same one everywhere. */
export const FACES = { mia: "/toys/mia.webp", dad: DADS_FACE } as const;

export const Face = ({ who }: { who: Seen["me"] }) => (
  <img className="weekend-face" src={FACES[who === "dad" ? "dad" : "mia"]} alt="" width="34" height="34" />
);
