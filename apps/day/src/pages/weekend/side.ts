// One side of the weekend: a connection of its own, and the secret that says whose side it is. Mia's and Dad's on one screen are
// two of these, so neither gets an answer that was meant for the other.
import { ConvexReactClient } from "convex/react";
import { getFunctionName, type FunctionReturnType } from "convex/server";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import type { More } from "../../../convex/weekend/lines";
import { server } from "../../live/account";
import { sentence, type Tell } from "../../live/problem";

export type Seen = NonNullable<FunctionReturnType<typeof api.weekend.see.see>>;
export type Idea = Seen["ifs"][number];
export type Thing = Seen["now"][number];
export type ThingId = Id<"weekendThings">;
export type Hand = FunctionReturnType<typeof api.weekend.see.hands>[number];

const newSecret = () => crypto.randomUUID().replaceAll("-", "");

let second: ConvexReactClient | null = null;
/** Dad's own connection. Only a page that shows both sides needs one more. */
export const dadsServer = () => (second ??= new ConvexReactClient(import.meta.env.VITE_CONVEX_URL));

const KEY = "elsewhere.weekend";
/** `lent`: somebody has a link to it, and may be on their way. */
export type Secrets = { mia: string; dad: string; lent?: true };
export const read = <Kept>(key: string): Kept | null => {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
};
export const keep = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage is blocked: it lasts as long as this tab.
  }
};

/** Whoever comes back after this long begins with a new weekend, and not in the middle of the last one. */
const STALE_MS = 20 * 60_000;
const KEPT = `${KEY}.at`;
const lately = () => Date.now() - (read<number>(KEPT) ?? 0) < STALE_MS;

export function keepLent() {
  const secrets = read<Secrets>(KEY);
  if (secrets) keep(KEY, { ...secrets, lent: true });
}

let starting: Promise<Secrets> | null = null;
/** A new weekend, and both of its phones. */
function begin(visitor: string): Promise<Secrets> {
  starting ??= (async () => {
    const secrets = { mia: newSecret(), dad: newSecret() };
    await server!.mutation(api.weekend.open.start, { visitor, ...secrets });
    keep(KEY, secrets);
    return secrets;
  })().finally(() => (starting = null));
  return starting;
}

/** Something has happened in it. */
const isPlayedIn = ({ dad, said, refused, ifs, last, now }: Seen) =>
  dad === "person" || !!said?.words || refused > 0 || ifs.length > 0 || !!last || now.some(({ by }) => by);

/** The weekend of this browser. A new visit begins a new one, unless another phone is in the last. */
export function useOwnWeekend(visitor: string) {
  const [secrets, set] = useState(() => (lately() ? read<Secrets>(KEY) : null));
  const [problem, fail] = useState<string | null>(null);
  const [tries, tryAgain] = useState(0);
  const mia = useSide(server!, secrets?.mia ?? null),
    dad = useSide(dadsServer(), secrets?.dad ?? null);
  // The one from the last visit is not shown before we know whether it goes on.
  const [isOld, ask] = useState(!!secrets);
  const isKnown = !!mia.seen && !!dad.seen;
  const isShared = !!secrets?.lent || (isKnown && Math.max(mia.seen!.phones, dad.seen!.phones) > 1);
  const isLeft = isOld && isKnown && !isShared && (isPlayedIn(mia.seen!) || isPlayedIn(dad.seen!));
  const isMissing = !secrets || mia.seen === null || isLeft;
  useEffect(() => {
    if (isOld && isKnown && !isLeft) ask(false);
  }, [isOld, isKnown, isLeft]);
  useEffect(() => {
    if (!isMissing) return;
    let gone = false;
    fail(null);
    begin(visitor).then(
      (made) => {
        if (gone) return;
        set(made);
        ask(false);
      },
      async (error) => {
        if (gone) return;
        if (!isLeft) return fail(sentence(error));
        // That was a lot of weekends. Then the last one starts over.
        await dad.act.play("played").catch(() => {});
        await mia.act.again().catch(() => {});
        if (!gone) ask(false);
      },
    );
    return () => void (gone = true);
  }, [isMissing, tries, visitor]);
  useEffect(() => {
    const stamp = () => keep(KEPT, Date.now());
    stamp();
    const timer = setInterval(stamp, 60_000);
    return () => clearInterval(timer);
  }, []);
  const waits = { seen: undefined };
  return {
    mia: isOld ? { ...mia, ...waits } : mia,
    dad: isOld ? { ...dad, ...waits } : dad,
    problem,
    retry: () => tryAgain(tries + 1),
  };
}

/** The side behind a link. The first phone to open it keeps it, and may come back. */
const HERE_MS = 12_000;
export function useLinkedSide(link: string) {
  const [secret] = useState(() => read<string>(`${KEY}.${link}`) ?? newSecret());
  const [isIn, enter] = useState(false);
  const [problem, fail] = useState<string | null>(null);
  useEffect(() => {
    let gone = false;
    server!.mutation(api.weekend.open.come, { link, seat: secret }).then(
      () => {
        keep(`${KEY}.${link}`, secret);
        if (!gone) enter(true);
      },
      (error) => gone || fail(sentence(error)),
    );
    return () => void (gone = true);
  }, [link, secret]);
  // It says that it is here for as long as somebody looks at it. Then the other screen knows when Dad is gone.
  useEffect(() => {
    if (!isIn) return;
    const { here, leave } = api.weekend.open;
    const say = () => document.hidden || void server!.mutation(here, { seat: secret }).catch(() => {});
    // A page that is being closed takes its live connection with it, so this goes out by itself. If it is lost, silence says the same.
    const go = () =>
      void fetch(`${server!.url}/api/mutation`, {
        method: "POST",
        keepalive: true,
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ path: getFunctionName(leave), args: { seat: secret }, format: "json" }),
      }).catch(() => {});
    const again = setInterval(say, HERE_MS);
    document.addEventListener("visibilitychange", say);
    addEventListener("pageshow", say);
    addEventListener("pagehide", go);
    return () => {
      clearInterval(again);
      document.removeEventListener("visibilitychange", say);
      removeEventListener("pageshow", say);
      removeEventListener("pagehide", go);
      go();
    };
  }, [isIn, secret]);
  return { side: useSide(server!, isIn ? secret : null), problem };
}

function useWatched<Answer>(
  watch: { onUpdate(tell: () => void): () => void; localQueryResult(): Answer | undefined } | null,
) {
  return useSyncExternalStore(
    useMemo(() => (tell: () => void) => watch?.onUpdate(tell) ?? (() => {}), [watch]),
    () => watch?.localQueryResult(),
  );
}

/** A finger sends where it is this often. The other screens glide in between. */
const SEND_MS = 70;

export type Side = ReturnType<typeof useSide>;
/** What this side sees, live, and everything it can do. `seen` is null when its weekend is over, and undefined until we know. */
export function useSide(client: ConvexReactClient, seat: string | null) {
  const seen = useWatched(
    useMemo(() => (seat ? client.watchQuery(api.weekend.see.see, { seat }) : null), [client, seat]),
  );
  const all = useWatched(
    useMemo(() => (seat ? client.watchQuery(api.weekend.see.hands, { seat }) : null), [client, seat]),
  );
  // This side of this tab, to tell a finger here from the same person's finger somewhere else.
  const [tab] = useState(newSecret);
  const hand = useMemo(() => all?.find((one) => one.tab !== tab) ?? null, [all, tab]);
  const sent = useRef({ at: 0, isOut: false });
  useEffect(() => {
    if (seat) void client.mutation(api.weekend.open.here, { seat }).catch(() => {});
  }, [client, seat]);

  const act = useMemo(() => {
    const { ifs, open, mouth, voice } = api.weekend,
      key = { seat: seat ?? "" };
    const answer = ({ id, picture }: Idea, skip: boolean) => ({ ...key, on: id, picture, skip });
    return {
      move: (on: Idea | null, thing: ThingId, at: number) =>
        client.mutation(ifs.move, { ...key, on: on?.id ?? null, thing, at }),
      show: (on: Idea, skip: boolean) => client.mutation(ifs.show, answer(on, skip)),
      yes: (on: Idea, skip: boolean) => client.mutation(ifs.yes, answer(on, skip)),
      look: (on: Idea) => client.mutation(ifs.look, { ...key, on: on.id }),
      end: (on: Idea) => client.mutation(ifs.end, { ...key, on: on.id }),
      undo: (on: Id<"weekendIfs">) => client.mutation(ifs.undo, { ...key, on }),
      way: (on: Idea) => client.mutation(ifs.way, { ...key, on: on.id }),
      again: () => client.mutation(open.again, key),
      link: () => client.mutation(open.link, key),
      /** Say something to our Dad. He answers on his own side. */
      tell: (text: string) => client.action(mouth.tell, { ...key, text }),
      /** The sound of what he said last. */
      aloud: (n: number) => client.action(voice.aloud, { ...key, n }),
      /** `isHere`: whoever sits at this screen is Dad, too. */
      play: (dad: "played" | "person", isHere = false) => client.mutation(open.play, { ...key, dad, isHere }),
      /** Where the finger is. Dropped when the last one is still on its way: only the newest counts. */
      hold(on: Idea | null, held: { thing: ThingId; x: number; y: number } | null) {
        const now = Date.now();
        if (held && (sent.current.isOut || now - sent.current.at < SEND_MS)) return;
        if (!client.connectionState().isWebSocketConnected) return;
        sent.current = { at: now, isOut: true };
        const done = () => (sent.current.isOut = false);
        client.mutation(ifs.hold, { ...key, tab, on: on?.id ?? null, held }).then(done, done);
      },
    };
  }, [client, seat, tab]);
  return { seen, hand, act, seat };
}

/** One of the lines he always says the same way. */
export const sayLine = (line: More, visitor: string) =>
  server ? server.action(api.weekend.voice.line, { visitor, line }) : Promise.reject(new Error("no voice"));

/** Do it, one at a time, and say so when it was refused. */
export function usePress(tell: Tell) {
  const [isBusy, set] = useState(false);
  const press = async (doing: () => Promise<unknown>) => {
    if (isBusy) return;
    set(true);
    try {
      await doing();
    } catch (error) {
      tell(sentence(error));
    } finally {
      set(false);
    }
  };
  return { isBusy, press };
}

/** Whether we have been cut off for longer than a blink. */
export function useIsCutOff(): boolean {
  const [isCutOff, set] = useState(false);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const look = ({ isWebSocketConnected }: { isWebSocketConnected: boolean }) => {
      if (isWebSocketConnected) {
        clearTimeout(timer);
        timer = undefined;
        set(false);
      } else timer ??= setTimeout(() => set(true), 1500);
    };
    look(server!.connectionState());
    const stop = server!.subscribeToConnectionState(look);
    return () => {
      clearTimeout(timer);
      stop();
    };
  }, []);
  return isCutOff;
}

/** Whether this browser has the page open in another tab. */
export function useOtherTab(): boolean {
  const [is, set] = useState(false);
  useEffect(() => {
    if (!("BroadcastChannel" in window)) return;
    const channel = new BroadcastChannel(KEY);
    channel.onmessage = ({ data }) => {
      set(data !== "bye");
      if (data === "hello") channel.postMessage("here");
    };
    channel.postMessage("hello");
    const leave = () => channel.postMessage("bye");
    addEventListener("pagehide", leave);
    return () => {
      removeEventListener("pagehide", leave);
      leave();
      channel.close();
    };
  }, []);
  return is;
}
