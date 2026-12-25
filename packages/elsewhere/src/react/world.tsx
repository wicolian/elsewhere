import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

type Nearest = { id: string | null; close: () => void };
const Nearest = createContext<Nearest>({ id: null, close: () => {} });

/**
 * Everything inside shows this world. `null` is reality. Once the world is merged, discarded or not found, it shows
 * `closed` instead, or nothing.
 */
export function World({
  id,
  closed = null,
  children,
}: {
  id: string | null;
  closed?: ReactNode;
  children?: ReactNode;
}) {
  const [closedId, setClosedId] = useState<string | null>(null);
  const nearest = useMemo(() => ({ id, close: () => setClosedId(id) }), [id]);
  if (id !== null && id === closedId) return <>{closed}</>;
  return <Nearest.Provider value={nearest}>{children}</Nearest.Provider>;
}

/** The id of the world this part of the screen shows, or null in reality. */
export const useWorld = (): string | null => useContext(Nearest).id;

/**
 * What a query says, or when its world has just closed, what it said last. That is on the screen for one moment only:
 * the nearest <World> is told, and shows `closed`.
 */
export function useAnswer<Answer>(answer: Answer, isClosed: boolean): Answer | undefined {
  const { close } = useContext(Nearest);
  const last = useRef<Answer>(undefined);
  useEffect(() => {
    if (isClosed) close();
    else last.current = answer;
  }, [answer, isClosed, close]);
  return isClosed ? last.current : answer;
}
