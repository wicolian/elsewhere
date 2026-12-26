import { useAction, useQuery } from "convex/react";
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

/** The page that connects a service, and where to go from there. */
export const connecting = (service: Service, then: string) =>
  `/connect/${service}?then=${encodeURIComponent(then)}`;
