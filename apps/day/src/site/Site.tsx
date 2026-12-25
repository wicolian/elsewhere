import { lazy, Suspense } from "react";
import { Route, Switch, useLocation } from "wouter";
import { Server } from "../live/account";
import { DayRoute } from "../pages/DayRoute";
import { Home } from "../pages/Home";
import { Lost } from "../pages/Lost";
import { Paper } from "../ui/Paper";
import { Mishap } from "./Mishap";

const Docs = lazy(() => import("../docs/Docs"));

export function Site() {
  const [place] = useLocation();
  return (
    <Server>
      <Paper>
        <Mishap place={place}>
          <Switch>
            <Route path="/" component={Home} />
            <Route path={/^\/(?:demo|day\/(?<id>\w+))\/?$/} component={DayRoute} />
            <Route path="/docs/*?">
              <Suspense>
                <Docs />
              </Suspense>
            </Route>
            <Route component={Lost} />
          </Switch>
        </Mishap>
      </Paper>
    </Server>
  );
}
