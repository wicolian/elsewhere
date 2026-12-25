import { useSearch } from "wouter";
import { useLocalDay } from "../live/local";
import { useTitle } from "../site/title";
import { DayPage } from "./Day";

/** A sample day, open to everybody. `?broke=fever&open=ask` arrives with the day already broken and one fix picked. */
export function Demo() {
  useTitle("Break a day");
  const wanted = new URLSearchParams(useSearch());
  const [broke, open] = [wanted.get("broke"), wanted.get("open")];
  const app = useLocalDay({ broke, solved: open !== null });
  return <DayPage app={app} first={open} />;
}
