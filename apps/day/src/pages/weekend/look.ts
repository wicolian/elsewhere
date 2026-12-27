// From what the server says to what stands on the board, with whatever is under the finger on top.
import { useEffect, useRef, useState } from "react";
import { meet } from "../../../convex/weekend/fit";
import { judgeAll } from "../../../convex/weekend/judge";
import type { Line } from "../../../convex/weekend/lines";
import type { Toy } from "./Board";
import { atOf, xAt, HEIGHT } from "./places";
import type { Hand, Idea, Seen, Side, Thing, ThingId } from "./side";
import { sentence, type Tell } from "../../live/problem";
import { nameOf } from "./words";

export type Trying = { thing: ThingId; at: number };

/** What is held or has just been dropped here, before the server knows of it. */
export function useTrying(side: Side, idea: Idea | null, tell: Tell) {
  const [tried, set] = useState<Trying | null>(null);
  // Before the server is there a thing goes by its name. What was dropped then is still the same thing.
  const idOf = (thing: ThingId) =>
    side.seen?.now.some(({ id }) => id === thing)
      ? thing
      : (side.seen?.now.find(({ name }) => name === thing)?.id ?? thing);
  const trying = tried && { ...tried, thing: idOf(tried.thing) };
  const [isHeld, hold] = useState(false);
  const turn = useRef(0);
  const drop = async (thing: ThingId, at: number) => {
    const mine = ++turn.current;
    set({ thing, at });
    try {
      await side.act.move(idea, idOf(thing), at);
    } catch (error) {
      tell(sentence(error));
    } finally {
      // A later one is on its way already.
      if (turn.current === mine) set(null);
    }
  };
  return {
    trying,
    isHeld,
    holding: {
      onTry: (thing: ThingId, at: number) => {
        turn.current++;
        hold(true);
        set({ thing, at });
      },
      onHold: (held: { thing: ThingId; x: number; y: number } | null) => side.act.hold(idea, held),
      onDrop: (thing: ThingId, at: number) => {
        hold(false);
        // Put back where it was, with nothing else moved: then nothing has happened.
        if (!idea && side.seen?.now.find(({ id }) => id === thing)?.at === at) {
          side.act.hold(null, null);
          return set(null);
        }
        void drop(thing, at);
      },
      onCancel: () => {
        hold(false);
        set(null);
      },
      onFixed: (name: string) => tell(`${name} has a fixed hour. Move something else.`),
    },
  };
}

export type Scene = {
  toys: Toy[];
  isIf: boolean;
  moved: Thing[];
  /** What the moved things run into, among what this person knows of. */
  inWay: Thing[];
  ghosts: number[];
};
export function sceneOf(seen: Seen, idea: Idea | null, trying: Trying | null, fresh: ThingId | null): Scene {
  const isIf = !!idea || !!trying;
  const was = new Map(seen.now.map(({ id, at }) => [id, at]));
  const all = (idea?.things ?? seen.now).map((one) =>
    one.id === trying?.thing ? { ...one, at: trying.at } : one,
  );
  const moved = all.filter(({ id, at }) => was.has(id) && was.get(id) !== at);
  // Of two that were both moved the one that came first is in the way.
  const last = trying?.thing ?? idea?.last;
  const inWay = all.filter(
    (one) =>
      (!moved.includes(one) || one.id !== last) &&
      moved.some((other) => other !== one && (!moved.includes(one) || other.id === last) && meet(one, other)),
  );
  const toys = all.map((one): Toy => {
    const isMoved = moved.includes(one) || one.id === trying?.thing;
    const look = inWay.includes(one)
      ? "broken"
      : one.off || (isIf && !isMoved && one.id !== fresh)
        ? "plaster"
        : "paint";
    const { id, toy, at, off, isPrivate } = one;
    return { id, name: nameOf(one), toy, at, off, isPrivate, isMoved, look, isHidden: false };
  });
  return { toys, isIf, moved, inWay, ghosts: moved.map(({ id }) => was.get(id)!) };
}

/**
 * What Dad says, a moment before the server says the same. He has all he needs to know on his own side, and a face that waits
 * for an answer from far away looks like it has not listened.
 */
export function useDad(his: Seen, idea: Idea | null, trying: Trying | null, isHeld: boolean) {
  const said: { line: Line; n: number; words?: string } = his.said ?? { line: "hello", n: 0 };
  const [ahead, guess] = useState<{ line: Line; n: number } | null>(null);
  const under =
    trying && his.now.find(({ id }) => id === trying.thing)?.at !== trying.at
      ? judgeAll(
          (idea?.things ?? his.now).map((one) => (one.id === trying.thing ? { ...one, at: trying.at } : one)),
          new Map(his.now.map(({ id, at }) => [id, at])),
          trying.thing,
          his.refused,
        ).line
      : null;
  const wasHeld = useRef(false);
  useEffect(() => {
    if (wasHeld.current && !isHeld && under) guess({ line: under, n: said.n + 1 });
    wasHeld.current = isHeld;
  }, [isHeld, under, said.n]);
  const { line, n, words = null } = ahead && ahead.n > said.n ? { ...ahead, words: null } : said;
  return { line, n, words, next: isHeld ? under : null };
}

/** What somebody has just added for real. It keeps its colour for a moment, also in a what if. */
export function useNews(seen: Seen | null | undefined): Thing | null {
  const known = useRef<Set<ThingId> | null>(null);
  const [news, set] = useState<Thing | null>(null);
  const now = seen?.now;
  useEffect(() => {
    if (!now) return;
    const before = known.current;
    known.current = new Set(now.map(({ id }) => id));
    const added = before && now.find(({ id, by }) => by && !before.has(id));
    if (added) set(added);
  }, [now]);
  useEffect(() => {
    if (!news) return;
    const gone = setTimeout(() => set(null), 4200);
    return () => clearTimeout(gone);
  }, [news]);
  return news;
}

/** The last thing that moved, also a moment after it became real: that is where the colour comes from. */
export function useSource(scene: Scene | null): number {
  const last = useRef(19 * 60);
  const at = scene?.moved.at(-1)?.at;
  if (at !== undefined) last.current = at;
  return last.current;
}

/** Where a finger somewhere else is right now, as an hour. */
export const overThere = (hand: Hand | null): Trying | null =>
  hand && { thing: hand.thing, at: atOf(xAt(hand.x, 1000), hand.y * HEIGHT, 1000) };
