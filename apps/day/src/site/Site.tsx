import { lazy, Suspense } from "react";
import { Route, Switch, useLocation } from "wouter";
import { server, Server } from "../live/account";

import { Home } from "../pages/Home";
// Not a file of its own like the others: it is small, and it stands there at once while its shop still opens.
import DryRun from "../pages/shop/DryRun";

import { Paper } from "../ui/Paper";
import { Mishap } from "./Mishap";

const Made = lazy(() => import("../pages/made/Made"));
const Lost = lazy(() => import("../pages/Lost").then((m) => ({ default: m.Lost })));
const Callback = lazy(() => import("../pages/Account").then((m) => ({ default: m.Callback })));
const Days = lazy(() => import("../pages/Account").then((m) => ({ default: m.Days })));
const SignIn = lazy(() => import("../pages/Account").then((m) => ({ default: m.SignIn })));
const DayRoute = lazy(() => import("../pages/DayRoute").then((m) => ({ default: m.DayRoute })));
const Bring = lazy(() => import("../pages/Bring").then((m) => ({ default: m.Bring })));
const Connect = lazy(() => import("../pages/Connect").then((m) => ({ default: m.Connect })));
const New = lazy(() => import("../pages/New").then((m) => ({ default: m.New })));
const Privacy = lazy(() => import("../pages/Privacy").then((m) => ({ default: m.Privacy })));
const Reply = lazy(() => import("../pages/Reply").then((m) => ({ default: m.Reply })));
const Toy = lazy(() => import("../pages/Toy").then((m) => ({ default: m.Toy })));
const Team = lazy(() => import("../pages/team/Team"));
const WhatIf = lazy(() => import("../pages/weekend/WhatIf"));
const Docs = lazy(() => import("../docs/Docs"));

export function Site() {
  const [place] = useLocation();
  if (/^\/(engine\/)?dry-run\/?$/.test(place))
    return (
      <Server>
        <Paper>
          <Mishap place={place}>
            <DryRun />
          </Mishap>
        </Paper>
      </Server>
    );
  return (
    <Server>
      <Paper>
        <Mishap place={place}>
          <Suspense
            fallback={
              <p className="unseen" role="status">
                Opening
              </p>
            }
          >
            <Switch>
              <Route path="/" component={Home} />
              <Route path={/^\/(?:demo|day\/(?<id>[a-z0-9]{31,37}))\/?$/} component={DayRoute} />
              <Route path="/new" component={server ? New : Lost} />
              <Route path="/calendar" component={server ? Bring : Lost} />
              <Route path={/^\/connect\/(?<service>calendar|mail)\/?$/} component={server ? Connect : Lost} />
              <Route path="/r/:token" component={server ? Reply : Lost} />
              <Route path={/^\/toy(?:\.html)?\/?$/} component={server ? Toy : Lost} />
              <Route path={/^\/team(?:\/[a-z0-9]+){0,2}\/?$/} component={server ? Team : Lost} />
              <Route path={/^\/what-if(?:\/[a-z0-9]+)?\/?$/} component={server ? WhatIf : Lost} />
              <Route path="/days" component={Days} />
              <Route path="/sign-in" component={SignIn} />
              <Route path="/callback" component={Callback} />
              <Route path="/made" component={Made} />
              <Route path="/privacy" component={Privacy} />
              <Route path="/docs/*?">
                <Docs />
              </Route>
              <Route component={Lost} />
            </Switch>
          </Suspense>
        </Mishap>
      </Paper>
    </Server>
  );
}
