import { TEMPERS } from "day-rules";
import { still } from "../../live/still";

// The film uses the same planner as the browser sample without holding up first paint.
const copies = TEMPERS.map((t) => still("parent", "fever", t.key));
const fixed = copies.find((c) => c.letters.some((l) => l.to === "dad" && l.asks))!;
postMessage({ days: copies.map((c) => c.fixed), letter: fixed.letters.find((l) => l.to === "dad")!.text });
