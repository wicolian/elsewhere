// Whoever only looks is shown it once: a hand takes dinner over to Sunday, and Dad answers for real. The first touch ends that,
// and from then on the board belongs to the visitor.
import { useEffect, useRef, useState, type Ref } from "react";
import { isCalm } from "../day/films";

/** Long enough to read what it says there. Then the hand comes, and has dinner about three and a half seconds in. */
const WAIT_MS = 2900;
/** The hop of the toy is over by then, however late the server was. */
const HOP_MS = 1600;
const COME_MS = 420,
  PRESS_MS = 180,
  CARRY_MS = 1000,
  REST_MS = 160;

/** Once in a visit, also when they come back to the front page from another one. */
let isOver = false;
const TOUCHES = ["pointerdown", "keydown", "focusin", "wheel"] as const;

/** `waits`: nobody has touched anything yet. */
export type Step = "no" | "waits" | "plays";
export function useShow({ isRipe, canSee }: { isRipe: boolean; canSee(): boolean }) {
  const [step, go] = useState<Step>(() => (isOver || isCalm() ? "no" : "waits"));
  const isDue = step !== "no";
  /** When the page last stood still. */
  const rested = useRef(0);
  const stop = () => {
    isOver = true;
    go("no");
  };
  useEffect(() => {
    if (!isDue) return;
    const how = { capture: true, passive: true };
    // On the way down to the weekend nobody has touched it yet.
    const touched = ({ type, target }: Event) => {
      const isIn = type !== "wheel" && target instanceof Element && !!target.closest(".weekend-pair");
      if (step === "plays" || isIn) stop();
    };
    for (const touch of TOUCHES) addEventListener(touch, touched, how);
    // Only the page itself: something on it may scroll without anybody.
    const scrolled = () => {
      if (step === "plays") stop();
      else rested.current = performance.now();
    };
    addEventListener("scroll", scrolled, { passive: true });
    return () => {
      for (const touch of TOUCHES) removeEventListener(touch, touched, how);
      removeEventListener("scroll", scrolled);
    };
  }, [isDue, step]);
  // They read from the first frame on, and not only since the server is there.
  const since = useRef(performance.now());
  useEffect(() => {
    const look = () => void (document.hidden || (since.current = performance.now()));
    document.addEventListener("visibilitychange", look);
    return () => document.removeEventListener("visibilitychange", look);
  }, []);
  useEffect(() => {
    if (step !== "waits" || !isRipe) return;
    let timer: ReturnType<typeof setTimeout>;
    const wait = () => {
      clearTimeout(timer);
      if (document.hidden) return;
      const left = Math.max(HOP_MS, since.current + WAIT_MS - performance.now());
      timer = setTimeout(() => {
        if (canSee() && performance.now() - rested.current > HOP_MS / 2) go("plays");
        else wait();
      }, left);
    };
    wait();
    document.addEventListener("visibilitychange", wait);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", wait);
    };
  }, [step, isRipe]);
  // Nobody sees it in a tab behind another one. It begins again when they are back.
  useEffect(() => {
    if (step !== "plays") return;
    const look = () => document.hidden && go("waits");
    document.addEventListener("visibilitychange", look);
    return () => document.removeEventListener("visibilitychange", look);
  }, [step]);
  return { step, stop };
}

type Point = { x: number; y: number };
type Doing = { lift(): void; follow(at: Point): void; drop(): void };
const smooth = (part: number) => (part < 0.5 ? 4 * part ** 3 : 1 - (2 - 2 * part) ** 3 / 2);
/** The hand comes, takes what stands at `from`, and lets go of it at `to`. Gives back how to stop that. */
export function carry(hand: HTMLElement, from: Point, to: Point, doing: Doing): () => void {
  const put = ({ x, y }: Point) =>
    void (hand.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`);
  let frame = 0,
    isUp = false;
  const begun = performance.now();
  const leave = () => {
    cancelAnimationFrame(frame);
    delete hand.dataset.on;
    delete hand.dataset.down;
  };
  const step = (now: number) => {
    const ms = Math.max(0, now - begun);
    if (ms < COME_MS) {
      const left = (1 - ms / COME_MS) ** 3;
      put({ x: from.x + 30 * left, y: from.y + 54 * left });
      hand.dataset.on = "";
    } else if (ms < COME_MS + PRESS_MS) {
      put(from);
      hand.dataset.down = "";
    } else {
      if (!isUp) doing.lift();
      isUp = true;
      const part = Math.min(1, (ms - COME_MS - PRESS_MS) / CARRY_MS),
        far = smooth(part);
      // Nobody moves a hand along a ruler.
      const at = {
        x: from.x + (to.x - from.x) * far + 8 * Math.sin(Math.PI * far),
        y: from.y + (to.y - from.y) * far,
      };
      put(at);
      doing.follow(at);
      if (ms >= COME_MS + PRESS_MS + CARRY_MS + REST_MS) {
        leave();
        return doing.drop();
      }
    }
    frame = requestAnimationFrame(step);
  };
  frame = requestAnimationFrame(step);
  return leave;
}

export const Hand = ({ ref }: { ref: Ref<HTMLSpanElement> }) => (
  <span className="weekend-hand" ref={ref} aria-hidden="true">
    <svg viewBox="0 0 24 24" width="48" height="48" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 14V4a2 2 0 0 1 4 0v5a2 2 0 0 1 4 0v1a2 2 0 0 1 4 0v1a2 2 0 0 1 4 0v3a8 8 0 0 1-8 8h-2c-2.800 0-4.500-.860-5.990-2.340l-3.600-3.600a2 2 0 0 1 2.830-2.820z" />
      <path d="M10 9v2.500M14 10v1.500M18 11v1" />
    </svg>
  </span>
);
