// The market as Convex keeps it. Everything here is a subscription, so eight agents and every visitor redraw the page by writing rows.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQuery_experimental as useQueryState } from "convex/react";
import { ConvexError } from "convex/values";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import type { AskView, CityView, Market, Review, TraceView } from "./types";

const HERE_MS = 15_000, NOTICE_MS = 6_000;

/** A random token that says this browser started a city. It is checked on the server and never shown to anybody else. */
function visitorToken(): string {
  const kept = localStorage.getItem("elsewhere.visitor");
  if (kept) return kept;
  const made = Array.from(crypto.getRandomValues(new Uint8Array(24)), (byte) => byte.toString(16).padStart(2, "0")).join("");
  localStorage.setItem("elsewhere.visitor", made);
  return made;
}

/** A shared link names the city after the hash, so it opens the same evening for everybody. */
const cityInLink = () => (location.hash.match(/^#city=([a-z0-9]+)$/)?.[1] ?? null) as Id<"cities"> | null;

export function useLiveMarket(): Market {
  const visitor = useMemo(visitorToken, []);
  const [id, setId] = useState(cityInLink), [notice, setNotice] = useState<string | null>(null), [skew, setSkew] = useState(0);
  const quiet = useRef(0);
  const tell = useCallback((problem: unknown) => {
    setNotice(problem instanceof ConvexError && typeof problem.data === "string" ? problem.data : "That did not go through. Try it once more.");
    clearTimeout(quiet.current);
    quiet.current = window.setTimeout(() => setNotice(null), NOTICE_MS);
  }, []);

  const startCity = useMutation(api.cities.start), here = useMutation(api.cities.here), breakBridge = useMutation(api.storms.breakBridge);
  const order = useMutation(api.orders.place), ask = useMutation(api.ask.start), keep = useMutation(api.ask.keep), stop = useMutation(api.ask.stop);

  const open = useCallback(async (fresh: boolean) => {
    try {
      const city = await startCity({ visitor, fresh });
      history.replaceState(null, "", `#city=${city}`);
      setId(city);
    } catch (problem) { tell(problem); }
  }, [startCity, visitor, tell]);
  useEffect(() => { if (!id) void open(false); }, [id, open]);
  useEffect(() => { const moved = () => setId(cityInLink()); addEventListener("hashchange", moved); return () => removeEventListener("hashchange", moved); }, []);

  // The evening only goes on while somebody is watching it.
  useEffect(() => {
    if (!id) return;
    const say = async () => {
      if (document.hidden) return;
      const sent = Date.now(), server = await here({ city: id, visitor }).catch(() => null);
      if (typeof server === "number") setSkew((sent + Date.now()) / 2 - server);
    };
    void say();
    const timer = setInterval(say, HERE_MS);
    document.addEventListener("visibilitychange", say);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", say); };
  }, [id, here, visitor]);

  const found = useQueryState({ query: api.cities.view, args: id ? { city: id, visitor } : "skip" });
  useEffect(() => { if (found.status === "error") { history.replaceState(null, "", location.pathname); setId(null); } }, [found.status]);
  const row = found.status === "success" ? found.data : null;
  const city = useMemo<CityView | null>(() => row && { ...row, realAt: row.realAt + skew }, [row, skew]);

  const asked = useQuery(api.ask.latest, id ? { city: id } : "skip") ?? null;
  const latest = useQueryState({ query: api.ask.view, args: asked ? { ask: asked } : "skip" });
  const question = latest.status === "success" ? latest.data : null;
  const open8: AskView | null = question && (question.state === "thinking" || question.state === "ready") ? question : null;
  const track = useQuery(api.ask.track, question?.state === "kept" ? { ask: question.id } : "skip") ?? null;

  return {
    city, ask: open8, track, notice, owner: row?.owner ?? false, useTrace, useReview,
    start: (words) => { if (id) ask({ city: id, visitor, question: words }).catch(tell); },
    keep: async (world, settle) => {
      try {
        const kept = await keep({ world, visitor, settle });
        if (!kept.ok) tell(new ConvexError("Reality moved while you were deciding. Settle what is marked, then try again."));
        return kept.ok;
      } catch (problem) { tell(problem); return false; }
    },
    clear: () => { if (open8) stop({ ask: open8.id as Id<"asks">, visitor }).catch(tell); },
    breakBridge: () => { if (id) breakBridge({ city: id, visitor }).catch(tell); },
    order: (home) => {
      const stalls = city?.stalls.filter((stall) => stall.open && !stall.popup) ?? [], stall = stalls[Math.floor(Math.random() * stalls.length)];
      if (id && stall) order({ city: id, visitor, stall: stall.key, home }).catch(tell);
    },
    again: () => void open(true),
  };
}

function useTrace(id: string | null): TraceView | null {
  const found = useQueryState({ query: api.ask.trace, args: id ? { trace: id as Id<"traces"> } : "skip" });
  return found.status === "success" ? (found.data as TraceView) : null;
}

function useReview(world: string | null): Review | null {
  const found = useQueryState({ query: api.ask.review, args: world ? { world } : "skip" });
  return found.status === "success" ? found.data : null;
}
