import { useAction } from "convex/react";
import { SAMPLES } from "day-rules";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Redirect, useLocation, useParams, useSearch } from "wouter";
import { api } from "../../convex/_generated/api";
import { useAccount, within } from "../live/account";
import { connecting, useService, type Service } from "../live/calendar";
import { sentence } from "../live/problem";
import { useTitle } from "../site/title";
import { viewOf } from "../town/view";
import { Footer } from "../ui/Footer";
import { Header } from "../ui/Header";
import { TownPrint } from "../ui/TownPrint";

const TOWN = viewOf(SAMPLES[0]!.day);

type Pitch = { title: string; promises: [string, string][]; button: string; why: string };
const PITCH: Record<Service, Pitch> = {
  calendar: {
    title: "Your day is in your calendar already.",
    promises: [
      ["We read one day.", "The one you ask for, when you ask for it."],
      ["We change nothing until you say so.", "And one button puts everything back the way it was."],
      [
        "We never touch what other people see.",
        "If somebody else is in it, we tell you what to do yourself.",
      ],
    ],
    button: "Connect Google Calendar",
    why: "This needs an account, so that nobody but you gets to your calendar.",
  },
  mail: {
    title: "Let your messages go by themselves.",
    promises: [
      ["They come from your own address.", "People press yes or no behind the link, and you see it here."],
      ["Only when you make a day yours.", "Nothing leaves for a plan you only look at."],
      ["Each one goes once.", "If we can't tell whether it went, we say so and don't send it again."],
    ],
    button: "Connect Gmail",
    why: "This needs an account, so that nobody but you can write in your name.",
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
  const { state, signIn } = useAccount();
  const [, go] = useLocation();
  const [leaving, setLeaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const connect = useAction(api.google.calendar.connect);
  const arrived = useAction(api.google.calendar.arrived);
  const { title, promises, button, why } = PITCH[service];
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

  if (connected && !proof) return <Redirect to={then} replace />;
  if (proof || state === "loading" || possible === undefined)
    return <Moment says={proof ? "Letting Google finish" : "One moment"} />;
  if (!possible || state === "off")
    return (
      <Page title={title}>
        <p>This copy of the site can't connect to Google yet. Everything else works.</p>
      </Page>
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
    <Page title={title}>
      <ul className="gets">
        {promises.map(([what, how]) => (
          <li key={what}>
            <b>{what}</b> {how}
          </li>
        ))}
      </ul>
      {problem && (
        <p className="unsure" role="alert">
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
          <p>{why}</p>
        </>
      )}
    </Page>
  );
}

const Page = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="page account">
    <Header />
    <main className="plain">
      <TownPrint id="real" view={TOWN} fade={0.2} className="town" label="" />
      <h1>{title}</h1>
      {children}
    </main>
    <Footer />
  </div>
);

/** A step that is over before anybody can read about it. It only speaks up when it takes long. */
export const Moment = ({ says }: { says: string }) => (
  <div className="page account">
    <Header />
    <main className="plain">
      <p className="opening" role="status">
        {says}
      </p>
    </main>
  </div>
);
