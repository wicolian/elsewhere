import { useAction, useMutation, useQuery } from "convex/react";
import { useEffect } from "react";
import { api } from "../../convex/_generated/api";

/** What can be connected: the calendar your day comes from, and the mailbox your messages leave from. */
export type Service = "calendar" | "mail";
export type Due = NonNullable<typeof api.google.calendar.due._returnType>;
/** What came along with a day out of a calendar. It is said once, so it travels with the address. */
export type Brought = Pick<typeof api.google.calendar.bring._returnType, "left" | "offers">;

/** `possible`: this copy of the site can connect it. `connected`: this person has. Undefined while we don't know. */
export function useService(service: Service) {
  const possible = useQuery(api.google.calendar.on);
  const state = useQuery(api.google.calendar.state);
  return {
    possible: possible?.[service],
    connected: state === undefined ? undefined : state?.[service] === "connected",
  };
}

/** Reads one day of your calendar, into a day of its own or into the one you name. */
export function useBring() {
  const bring = useAction(api.google.calendar.bring);
  return (into: Omit<Parameters<typeof bring>[0], "zone">) => bring({ ...into, zone: zoneHere() });
}
export const zoneHere = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

/** A calendar is followed while its owner is around. So often we say that they are. */
const AGAIN_MS = 4 * 60_000;

/** The calendar that today and tomorrow follow. Null when it can't be followed, undefined while we don't know. */
export function useSync() {
  const { connected } = useService("calendar");
  const state = useQuery(api.google.sync.state);
  const here = useMutation(api.google.sync.here);
  const turn = useMutation(api.google.sync.turn);
  const isOn = !!connected && !!state?.on;
  useEffect(() => {
    if (!isOn) return;
    let said = -Infinity;
    const say = () => {
      if (document.hidden || Date.now() - said < AGAIN_MS) return;
      said = Date.now();
      // Nobody has to hear of it. The next time tries again.
      here({ zone: zoneHere() }).catch(() => (said = -Infinity));
    };
    say();
    const again = setInterval(say, AGAIN_MS / 4);
    document.addEventListener("visibilitychange", say);
    return () => {
      clearInterval(again);
      document.removeEventListener("visibilitychange", say);
    };
  }, [isOn, here]);
  return state && { ...state, turn: (on: boolean) => turn({ on, zone: zoneHere() }) };
}
export type Sync = NonNullable<ReturnType<typeof useSync>>;

/** The page that connects a service, and where to go from there. */
export const connecting = (service: Service, then: string) =>
  `/connect/${service}?then=${encodeURIComponent(then)}`;
