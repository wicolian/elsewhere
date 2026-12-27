// Two days, and the toys on them. A toy that is held follows the finger directly, without React in between: only when it comes
// to another hour does the page think again.
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { dayOf } from "../../../convex/weekend/fit";
import { isCalm } from "../day/films";
import {
  atOf,
  dayAndHour,
  DAYS,
  GROUND,
  HEIGHT,
  hour,
  LANE,
  nudged,
  onAt,
  place,
  shareOf,
  xAt,
  xOf,
  yOf,
} from "./places";
import { carry, Hand as ShowingHand } from "./Show";
import type { Hand, ThingId } from "./side";

export type Toy = {
  id: ThingId;
  name: string;
  toy: string;
  at: number;
  off: boolean;
  isPrivate: boolean;
  isMoved: boolean;
  look: "paint" | "plaster" | "broken";
  /** Somebody else's, while you look with their eyes. It fades in and out where it is. */
  isHidden: boolean;
};
export type Holding = {
  /** The hour under the finger. */
  onTry(thing: ThingId, at: number): void;
  /** Where the finger is, for the other screens. Null: let go without a drop. */
  onHold(held: { thing: ThingId; x: number; y: number } | null): void;
  onDrop(thing: ThingId, at: number): void;
  onCancel(): void;
  /** It can't be moved, and they tried. */
  onFixed(name: string): void;
};
type Props = {
  toys: Toy[];
  isIf: boolean;
  /** Where things are for real, while they stand somewhere else. */
  ghosts: number[];
  /** Colour runs out from here and comes back from here. */
  source: number;
  hand: Hand | null;
  /** The face of whoever carries a toy that moves by itself. */
  carrier?: string | undefined;
  /** It hops, so that you see what can be moved. `isOnce`: something else is about to show it. */
  wag?: { thing: ThingId; isOnce: boolean } | null;
  /** The page moves this by itself, the way a finger would. */
  shows?: { thing: ThingId; at: number; onDone(): void } | null;
  holding: Holding | null;
  label: string;
};

const FRAMES = ["paint", "plaster", "broken"] as const;
/** In colour each toy has a small picture of its own, a fifth of the size: that is all the first screen needs. */
const pictureOf = (toy: string, frame: number) =>
  frame
    ? { backgroundImage: `url(/toys/${toy}.webp)`, backgroundPositionY: `${(frame * 100) / 3}%` }
    : { backgroundImage: `url(/toys/first/${toy}.webp)` };
const TREES: [toy: string, x: number, size: number][] = [
  ["tree0", 21, 0.86],
  ["tree2", 37, 1],
  ["tree1", 52, 0.82],
  ["tree3", 68, 0.98],
  ["tree4", 90, 0.9],
];
const CARRY_MS = 950;
/** Further than a tap that slips. */
const SLIP = 5;
const PAUSE_MS = 700;

export function Board({ toys, isIf, ghosts, source, hand, carrier, wag, shows, holding, label }: Props) {
  const board = useRef<HTMLDivElement>(null);
  const nodes = useRef(new Map<ThingId, HTMLButtonElement>());
  const [width, measure] = useState(340);
  useLayoutEffect(() => {
    const node = board.current!;
    // On a new board everything already stands where it belongs. Nothing flies in from the corner.
    node.dataset.fresh = "";
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => delete node.dataset.fresh);
    });
    // While the window changes it can be no width at all for a moment, and everything would run to the edge and back.
    const look = () => node.clientWidth && measure(node.clientWidth);
    look();
    const watch = new ResizeObserver(look);
    watch.observe(node);
    return () => {
      cancelAnimationFrame(frame);
      watch.disconnect();
    };
  }, []);

  const drag = useRef<{
    id: ThingId;
    dx: number;
    dy: number;
    x: number;
    y: number;
    at: number;
    isOn: boolean;
  } | null>(null);
  const [heldId, holdId] = useState<ThingId | null>(null);
  const others = hand && hand.thing !== heldId ? hand : null;
  const placed = place(
    toys.filter(({ isHidden }) => !isHidden),
    width,
  );

  // Every toy that nobody holds goes to its place.
  const before = useRef(new Map<ThingId, number>());
  const settled = useRef(new Map<ThingId, number>());
  const lately = useRef<{ id: ThingId; until: number } | null>(null);
  if (others) lately.current = { id: others.thing, until: Date.now() + 600 };
  useLayoutEffect(() => {
    const from = { x: xOf(source, width), y: yOf(source) };
    for (const one of toys) {
      const node = nodes.current.get(one.id);
      if (!node) continue;
      const spot = placed.get(one.id) ?? { x: xOf(one.at, width), y: yOf(one.at), tagX: 0, row: 0 };
      node.style.setProperty("--tag-x", `${spot.tagX}px`);
      node.style.setProperty("--tag-row", `${spot.row}`);
      const far = Math.hypot(spot.x - from.x, spot.y - from.y) / Math.hypot(width, HEIGHT);
      node.style.setProperty("--wait", `${Math.round(far * 520)}ms`);
      const was = before.current.get(one.id);
      before.current.set(one.id, one.at);
      if (one.id === heldId || one.id === others?.thing) continue;
      const isMine = settled.current.get(one.id) === one.at,
        isHandedOver = lately.current?.id === one.id && lately.current.until > Date.now();
      if (was !== undefined && was !== one.at && !isMine && !isHandedOver && !isCalm()) {
        node.dataset.carried = "";
        setTimeout(() => delete node.dataset.carried, CARRY_MS);
      }
      settled.current.delete(one.id);
      moveTo(node, spot.x, spot.y);
    }
  });

  // Somebody else's finger comes a few times a second. In between, the toy glides after it.
  const glide = useRef({ x: 0, y: 0 });
  const target = useRef({ x: 0, y: 0 });
  if (others) target.current = { x: xAt(others.x, width), y: others.y * HEIGHT };
  const theirs = others?.thing;
  useEffect(() => {
    const node = theirs && nodes.current.get(theirs);
    if (!node) return;
    const rect = node.getBoundingClientRect(),
      base = board.current!.getBoundingClientRect();
    glide.current = { x: rect.left - base.left, y: rect.top - base.top };
    let frame = 0,
      last = performance.now();
    const step = (now: number) => {
      const part = isCalm() ? 1 : 1 - Math.exp(-(now - last) / 55);
      last = now;
      glide.current.x += (target.current.x - glide.current.x) * part;
      glide.current.y += (target.current.y - glide.current.y) * part;
      moveTo(node, glide.current.x, glide.current.y);
      keepIn(node, glide.current.x, width);
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [theirs, width]);

  const canMove = (one: Toy) => holding && !one.isPrivate && !one.isHidden;
  const down = (one: Toy) => (event: PointerEvent<HTMLButtonElement>) => {
    if (event.button || !holding || drag.current) return;
    const base = board.current!.getBoundingClientRect(),
      rect = event.currentTarget.getBoundingClientRect();
    const [x, y] = [rect.left - base.left, rect.top - base.top];
    drag.current = {
      ...{ id: one.id, dx: event.clientX - x, dy: event.clientY - y, x: event.clientX, y: event.clientY },
      ...{ at: one.at, isOn: false },
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const lift = () => {
    const now = drag.current!;
    now.isOn = true;
    nodes.current.get(now.id)?.classList.add("held");
    holdId(now.id);
    holding?.onTry(now.id, now.at);
  };
  const follow = (x: number, y: number) => {
    const now = drag.current!,
      node = nodes.current.get(now.id);
    if (!node) return;
    moveTo(node, x, y);
    keepIn(node, x, width);
    const at = atOf(x, y, width);
    if (at !== now.at) {
      now.at = at;
      holding?.onTry(now.id, at);
    }
    holding?.onHold({ thing: now.id, x: shareOf(x, width), y: y / HEIGHT });
  };
  const move = (one: Toy) => (event: PointerEvent<HTMLButtonElement>) => {
    const now = drag.current;
    if (!now || now.id !== one.id || !holding) return;
    if (!now.isOn) {
      if (Math.hypot(event.clientX - now.x, event.clientY - now.y) < SLIP) return;
      if (!canMove(one)) {
        drag.current = null;
        shake(event.currentTarget);
        return holding.onFixed(one.name);
      }
      lift();
    }
    const x = Math.min(width - 24, Math.max(24, event.clientX - now.dx)),
      y = Math.min(HEIGHT - 26, Math.max(44, event.clientY - now.dy));
    const was = now.at;
    follow(x, y);
    if (now.at !== was) navigator.vibrate?.(6);
  };
  const letGo = (isDrop: boolean) => {
    const now = drag.current;
    drag.current = null;
    if (!now?.isOn || !holding) return;
    nodes.current.get(now.id)?.classList.remove("held");
    holdId(null);
    if (isDrop) {
      settled.current.set(now.id, now.at);
      holding.onDrop(now.id, now.at);
    } else {
      holding.onHold(null);
      holding.onCancel();
    }
  };
  // The page's own hand does what a finger does, with the same three steps. When it is stopped, dinner goes back.
  const showing = useRef<HTMLSpanElement>(null);
  const steps = useRef({ lift, follow, letGo });
  useEffect(() => void (steps.current = { lift, follow, letGo }));
  const shown = shows?.thing;
  useEffect(() => {
    const from = shown && placed.get(shown),
      one = toys.find(({ id }) => id === shown);
    if (!shows || !from || !one || !showing.current || drag.current) return;
    const stop = carry(
      showing.current,
      from,
      { x: xOf(shows.at, width), y: yOf(shows.at) },
      {
        lift() {
          drag.current = { ...{ id: one.id, dx: 0, dy: 0, x: 0, y: 0 }, at: one.at, isOn: true };
          steps.current.lift();
        },
        follow: ({ x, y }) => steps.current.follow(x, y),
        drop() {
          steps.current.letGo(true);
          shows.onDone();
        },
      },
    );
    return () => {
      stop();
      steps.current.letGo(false);
    };
  }, [shown]);
  // With the arrow keys it lands when they pause, so nobody answers to every step on the way.
  const keys = useRef<{ id: ThingId; at: number; timer: ReturnType<typeof setTimeout> } | null>(null);
  const latest = useRef(holding);
  useEffect(() => void (latest.current = holding));
  const landKeys = () => {
    const now = keys.current;
    if (!now) return;
    clearTimeout(now.timer);
    keys.current = null;
    latest.current?.onDrop(now.id, now.at);
  };
  const press = (one: Toy) => (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "Escape") {
      if (!keys.current) return letGo(false);
      clearTimeout(keys.current.timer);
      keys.current = null;
      return holding?.onCancel();
    }
    if (event.key === "Enter" && keys.current) return landKeys();
    const [days, hours] = KEYS[event.key] ?? [];
    if (days === undefined || hours === undefined || !holding) return;
    event.preventDefault();
    if (!canMove(one)) return holding.onFixed(one.name);
    const at = nudged(one.at, days, hours);
    if (at === one.at) return;
    clearTimeout(keys.current?.timer);
    keys.current = { id: one.id, at, timer: setTimeout(landKeys, PAUSE_MS) };
    settled.current.set(one.id, at);
    holding.onTry(one.id, at);
  };

  return (
    <div
      ref={board}
      className={"weekend-board" + (isIf ? " is-if" : "")}
      role="group"
      aria-label={label}
      style={{ "--px": `${xOf(source, width)}px`, "--py": `${yOf(source)}px`, height: HEIGHT } as object}
    >
      <Ground look="plaster" />
      <Ground look="paint" />
      {DAYS.map((day, i) => (
        <h3 key={day} style={{ top: i * LANE }}>
          {day}
        </h3>
      ))}
      {ghosts.map((at) => (
        <i key={at} className="ghost" style={{ left: xOf(at, width), top: yOf(at) }} />
      ))}
      {toys.map((one) => (
        <button
          key={one.id}
          type="button"
          ref={(node) => void (node ? nodes.current.set(one.id, node) : nodes.current.delete(one.id))}
          className={[
            "weekend-toy",
            one.id === theirs && "held theirs",
            one.id === heldId && "held",
            one.id === wag?.thing && (wag.isOnce ? "wag once" : "wag"),
            canMove(one) && "moves",
            one.isHidden && "hidden",
            one.off && "off",
          ]
            .filter(Boolean)
            .join(" ")}
          data-look={one.look}
          style={
            {
              zIndex: one.isMoved ? 4 : 3,
              "--hour": shareOf(xOf(one.at, 1000), 1000),
              "--day": dayOf(one.at),
            } as object
          }
          tabIndex={one.isHidden || !holding ? -1 : 0}
          aria-hidden={one.isHidden || undefined}
          aria-label={`${one.name}, ${onAt(one.at)}${one.off ? ", off" : ""}${
            one.look === "broken" ? ", in the way" : ""
          }${canMove(one) ? ". Drag it, or use the arrow keys" : ""}`}
          onPointerDown={down(one)}
          onPointerMove={move(one)}
          onPointerUp={() => letGo(true)}
          onPointerCancel={() => letGo(false)}
          onKeyDown={press(one)}
          onBlur={landKeys}
        >
          <span className="art" aria-hidden="true">
            {FRAMES.map((frame, i) => (
              <i key={frame} className={frame} style={pictureOf(one.toy, i)} />
            ))}
          </span>
          {carrier && <img className="carrier" src={carrier} alt="" />}
          <span className="tag" aria-hidden="true">
            <b>{one.name}</b>
            <time>{one.off ? "Off" : hour(one.at)}</time>
          </span>
          <span className="bubble" aria-hidden="true">
            {dayAndHour(
              one.id === theirs && others ? atOf(xAt(others.x, width), others.y * HEIGHT, width) : one.at,
            )}
          </span>
        </button>
      ))}
      {holding && <ShowingHand ref={showing} />}
    </div>
  );
}

const KEYS: Record<string, [days: number, hours: number]> = {
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
};

const moveTo = (node: HTMLElement, x: number, y: number) =>
  void (node.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`);
/** The words above a toy at the edge stay on the board. */
const keepIn = (node: HTMLElement, x: number, width: number) =>
  node.style.setProperty("--bubble-x", `${Math.min(width - 62, Math.max(62, x)) - x}px`);
const shake = (node: HTMLElement) =>
  void (
    isCalm() ||
    node.firstElementChild!.animate(
      [0, -5, 5, -3, 0].map((x) => ({ transform: `translateX(${x}px)` })),
      { duration: 320 },
    )
  );

function Ground({ look }: { look: "paint" | "plaster" }) {
  const frame = look === "paint" ? 0 : 1;
  return (
    <div className={"ground " + look} aria-hidden="true">
      {DAYS.map((day, lane) => (
        <div key={day} className="plank" style={{ top: lane * LANE + GROUND - 34 }}>
          {TREES.map(([toy, x, size]) => (
            <i
              key={x}
              style={{
                left: `${x}%`,
                scale: String(size),
                ...pictureOf(toy, frame),
              }}
            />
          ))}
        </div>
      ))}
    </div>
  );
}
