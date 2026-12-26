import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { ConvexError } from "convex/values";
import { useCallback, useEffect, useRef, useState } from "react";
import type { TeamWay } from "day-rules";
import { api } from "../../../convex/_generated/api";
import { sentence } from "../../live/problem";
import { visitor } from "../../live/visitor";

export type Guest = FunctionReturnType<typeof api.team.town.guests>["all"][number];
const STILL_MS = 15_000,
  /** A hand is sent on this often at most, and only while somebody is there to see it. */
  HAND_MS = 700;

/** Be in a town, and see who else is. A page nobody looks at says nothing, so its visitor leaves after a while. */
export function useHere(town: string) {
  const me = visitor();
  const here = useMutation(api.team.town.here),
    leave = useMutation(api.team.town.leave),
    send = useMutation(api.team.town.point);
  const seen = useQuery(api.team.town.guests, { town, visitor: me });
  // The time of the server when it last heard of us.
  const [now, setNow] = useState(0),
    [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    let over = false;
    const say = () => {
      if (document.hidden) return;
      here({ town, visitor: me }).then(
        (at) => !over && setNow(at),
        // A lost connection comes back by itself. A town that is full says so.
        (error: unknown) => !over && error instanceof ConvexError && setProblem(sentence(error)),
      );
    };
    const go = () => void leave({ town, visitor: me }).catch(() => {});
    say();
    const again = setInterval(say, STILL_MS);
    document.addEventListener("visibilitychange", say);
    addEventListener("pagehide", go);
    return () => {
      over = true;
      clearInterval(again);
      document.removeEventListener("visibilitychange", say);
      removeEventListener("pagehide", go);
    };
  }, [town, me, here, leave]);

  const guests = (seen?.all ?? []).filter(({ you, at }) => you || at > now - (seen?.goneAfter ?? 0));
  const others = guests.filter(({ you }) => !you);

  const mine = useRef({
    x: null as number | null,
    y: null as number | null,
    looksAt: null as TeamWay | null,
  });
  const waiting = useRef<ReturnType<typeof setTimeout>>(undefined);
  const flush = useCallback(() => {
    waiting.current = undefined;
    void send({ town, visitor: me, ...mine.current }).catch(() => {});
  }, [send, town, me]);
  const isSeen = others.length > 0;
  const point = useCallback(
    ({ x, y }: { x: number; y: number }) => {
      Object.assign(mine.current, { x, y });
      if (isSeen) waiting.current ??= setTimeout(flush, HAND_MS);
    },
    [flush, isSeen],
  );
  /** Which plan they have open. Also said when nobody is there yet: whoever comes next sees it. */
  const look = useCallback(
    (looksAt: TeamWay | null) => {
      if (mine.current.looksAt === looksAt) return;
      mine.current.looksAt = looksAt;
      flush();
    },
    [flush],
  );
  useEffect(() => () => clearTimeout(waiting.current), []);
  return { guests, others, you: guests.find(({ you }) => you), isIn: now > 0, problem, point, look };
}
