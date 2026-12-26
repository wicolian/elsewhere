import { useMutation } from "convex/react";
import { ConvexError } from "convex/values";
import { Component, useEffect, useState, type ReactNode } from "react";
import { Link, Route, Switch, useLocation } from "wouter";
import { api } from "../../../convex/_generated/api";
import { sentence } from "../../live/problem";
import { visitor } from "../../live/visitor";
import { useTitle } from "../../site/title";
import { Invitation, Moment } from "../account/Invitation";
import { Lost } from "../Lost";
import { Made } from "./Made";
import { Crew, Join, Mine } from "./Real";
import "./team.css";

/** Everything under `/team`. A link is the key of a made-up town, and real teams ask who you are. */
export default function Team() {
  return (
    <Switch>
      <Route path="/team" component={Open} />
      <Route path="/team/mine" component={Mine} />
      <Route path="/team/of/:team">
        {({ team }) => (
          <Shut key={team}>
            <Crew team={team} />
          </Shut>
        )}
      </Route>
      <Route path="/team/join/:invite">
        {({ invite }) => (
          <Shut key={invite}>
            <Join invite={invite} />
          </Shut>
        )}
      </Route>
      <Route path="/team/:town">
        {({ town }) => (
          <Shut key={town}>
            <Made town={town} />
          </Shut>
        )}
      </Route>
      <Route component={Lost} />
    </Switch>
  );
}

/** Kept outside, so that a page that starts twice still opens one town. */
let opening: Promise<string> | null = null;

/** A fresh town. Its link takes the place of this address, so what is up there is what you pass on. */
function Open() {
  useTitle("One town");
  const open = useMutation(api.team.town.open),
    [, go] = useLocation();
  const [problem, setProblem] = useState<string | null>(null),
    [tries, setTries] = useState(0);
  useEffect(() => {
    let over = false;
    opening ??= open({ visitor: visitor() }).finally(() => (opening = null));
    opening.then(
      (town) => !over && go(`/team/${town}`, { replace: true }),
      (error: unknown) => !over && setProblem(sentence(error)),
    );
    return () => void (over = true);
  }, [open, go, tries]);
  if (!problem) return <Moment says="Opening the town" />;
  return (
    <Invitation title="The town stays shut for now">
      <p>{problem}</p>
      <button type="button" className="go" onClick={() => (setProblem(null), setTries(tries + 1))}>
        Try again
      </button>
    </Invitation>
  );
}

/** The server says no with a sentence. Anything else is not ours to explain. */
class Shut extends Component<{ children: ReactNode }, { says: string | null }> {
  override state = { says: null as string | null };
  static getDerivedStateFromError(error: unknown) {
    if (error instanceof ConvexError && typeof error.data === "string") return { says: error.data };
    throw error;
  }
  override render() {
    const { says } = this.state;
    if (says === null) return this.props.children;
    return (
      <Invitation title="Nobody is here">
        <p>{says}</p>
        <Link className="go" href="/team">
          Open a new town
        </Link>
      </Invitation>
    );
  }
}
