import { useMutation } from "convex/react";
import { useState } from "react";
import { Link } from "wouter";
import { api } from "../../../convex/_generated/api";
import { connecting, useService, useSync, type Service } from "../../live/calendar";
import { sentence } from "../../live/problem";
import { Notice } from "../../ui/Notice";
import { Following } from "./Following";

const SERVICES: [Service, string, string][] = [
  ["calendar", "Google Calendar", "Read a day and approve changes."],
  ["mail", "Gmail", "Send from your address."],
];

/** What this account may use at Google, and the way to take it back. */
export function Services() {
  const services = { calendar: useService("calendar"), mail: useService("mail") };
  const sync = useSync();
  const disconnect = useMutation(api.google.calendar.disconnect);
  const [problem, setProblem] = useState<string | null>(null);
  const here = SERVICES.filter(([key]) => services[key].possible);
  if (!here.length) return null;
  return (
    <section className="connections" aria-labelledby="services">
      <h2 id="services">Connections</h2>
      <ul>
        {here.map(([key, name, does]) => (
          <li key={key}>
            <b>{name}</b>
            <span>{does}</span>
            {key === "calendar" && sync && (
              <Following sync={sync} onProblem={(error) => setProblem(sentence(error))} />
            )}
            <div className="choices">
              {services[key].connected ? (
                <button
                  type="button"
                  className="quiet"
                  onClick={() => disconnect({ what: key }).catch((error) => setProblem(sentence(error)))}
                >
                  Disconnect
                </button>
              ) : (
                <Link aria-label={`Connect ${name}`} className="quiet" href={connecting(key, "/days")}>
                  Connect
                </Link>
              )}
            </div>
          </li>
        ))}
      </ul>
      <Notice says={problem} close={() => setProblem(null)} />
    </section>
  );
}
