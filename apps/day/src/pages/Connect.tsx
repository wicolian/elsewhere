import { SAMPLES } from "day-rules";
import { useAction, useQuery } from "convex/react";
import { useEffect, useRef, useState } from "react";
import { Link, Redirect, useLocation, useParams, useSearch } from "wouter";
import { api } from "../../convex/_generated/api";
import { useAccount, within } from "../live/account";
import { connecting, useService, type Service } from "../live/calendar";
import { sentence } from "../live/problem";
import { useTitle } from "../site/title";
import { Invitation, Moment } from "./account/Invitation";
import { MadeUp } from "./account/MadeUp";

/** Where a calendar is followed, that is said first. */
const FOLLOWED =
  "Today and tomorrow follow your calendar here, until you turn that off. We write to it only when you press a button, and never to events with guests.";

const PITCH = {
  calendar: {
    title: "Start with your calendar",
    promise:
      "We read one day. You approve changes to your own events and can undo them. You handle shared events.",
    button: "Connect Google Calendar",
  },
  mail: {
    title: "Send from your Gmail",
    promise:
      "Messages leave only when you keep a plan. People reply by link. If delivery is uncertain, we tell you and never retry.",
    button: "Connect Gmail",
  },
};

/**
 * Says what we will do with your calendar or your mailbox before Google asks. Google sends you back here, and from here
 * you go on to where you came from.
 */
export function Connect() {
  const service = useParams<{ service: string }>().service as Service;
  const search = new URLSearchParams(useSearch());
  const then = within(search.get("then"));
  const proof = search.get("arrived");
  const { possible, connected } = useService(service);
  const isFollowed = useQuery(api.google.sync.on) && service === "calendar";
  const { state, signIn } = useAccount();
  const [, go] = useLocation();
  const [leaving, setLeaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const connect = useAction(api.google.calendar.connect);
  const arrived = useAction(api.google.calendar.arrived);
  const [isPretending, setPretending] = useState(false);
  const { title, promise, button } = PITCH[service];
  const example = SAMPLES[service === "calendar" ? 2 : 1]!.day;
  useTitle(button);

  const finishing = useRef(false);
  useEffect(() => {
    if (!proof || state !== "in" || finishing.current) return;
    finishing.current = true;
    arrived({ proof })
      .then(() => go(then, { replace: true }))
      .catch((error: unknown) => {
        setProblem(sentence(error));
        go(connecting(service, then), { replace: true });
      });
  }, [proof, state, arrived, go, service, then]);

  if (isPretending) return <MadeUp back={() => setPretending(false)} />;
  const pretend = isFollowed && (
    <button type="button" className="quiet" onClick={() => setPretending(true)}>
      Watch a made-up calendar first
    </button>
  );
  if (connected && !proof) return <Redirect to={then} replace />;
  if (state === "loading" || possible === undefined || (proof && state === "in"))
    return <Moment says={proof ? "Letting Google finish" : "One moment"} />;
  if (!possible || state === "off")
    return (
      <Invitation title={title} day={example}>
        <p>
          {state === "off" ? "Sign-in is off here." : "This connection isn’t available here."}{" "}
          {service === "calendar"
            ? "You can still type your day."
            : "You can still pass messages on yourself."}
        </p>
        <Link className="go" href={service === "calendar" ? "/new" : then === "/days" ? "/" : then}>
          {service === "calendar" ? "Type your day" : "Go back"}
        </Link>
        {pretend}
      </Invitation>
    );

  const start = async () => {
    setLeaving(true);
    setProblem(null);
    try {
      const { url } = await connect({ what: service, back: location.origin + connecting(service, then) });
      location.assign(url);
    } catch (error) {
      setProblem(sentence(error));
      setLeaving(false);
    }
  };
  return (
    <Invitation title={title} day={example}>
      <p>{isFollowed ? FOLLOWED : promise}</p>
      {problem && (
        <p className="issue" role="alert">
          {problem}
        </p>
      )}
      {state === "in" ? (
        <button type="button" className="go" onClick={() => void start()} disabled={leaving}>
          {leaving ? "Opening Google" : button}
        </button>
      ) : (
        <>
          <button type="button" className="go" onClick={() => signIn(connecting(service, then))}>
            Sign in first
          </button>
          <p>Only you can connect your Google account.</p>
        </>
      )}
      {pretend}
    </Invitation>
  );
}
