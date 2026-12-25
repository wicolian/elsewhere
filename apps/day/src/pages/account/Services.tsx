import { useMutation } from "convex/react";
import { useState } from "react";
import { Link } from "wouter";
import { api } from "../../../convex/_generated/api";
import { connecting, useService, type Service } from "../../live/calendar";
import { sentence } from "../../live/problem";
import { Notice } from "../../ui/Notice";

const SERVICES: [Service, string, string][] = [
  ["calendar", "Google Calendar", "Your day comes from it, and the new day goes back into it."],
  ["mail", "Gmail", "Your messages leave from your own address."],
];

/** What this account may use at Google, and the way to take it back. */
export function Services() {
  const services = { calendar: useService("calendar"), mail: useService("mail") };
  const disconnect = useMutation(api.google.calendar.disconnect);
  const [problem, setProblem] = useState<string | null>(null);
  const here = SERVICES.filter(([key]) => services[key].possible);
  if (!here.length) return null;
  return (
    <section className="people services" aria-labelledby="services">
      <h2 id="services">Your calendar and your mail</h2>
      <ul>
        {here.map(([key, name, does]) => (
          <li key={key}>
            <b>{name}</b>
            <span>{does}</span>
            <div className="acts">
              {services[key].connected ? (
                <button
                  type="button"
                  className="quiet"
                  onClick={() => disconnect({ what: key }).catch((error) => setProblem(sentence(error)))}
                >
                  Disconnect
                </button>
              ) : (
                <Link href={connecting(key, "/days")}>Connect</Link>
              )}
            </div>
          </li>
        ))}
      </ul>
      <Notice says={problem} close={() => setProblem(null)} />
    </section>
  );
}
