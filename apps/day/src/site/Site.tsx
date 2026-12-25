import { lazy, Suspense } from "react";
import { Route, Switch, useLocation } from "wouter";
import { server, Server } from "../live/account";
import { Callback, Days, SignIn } from "../pages/Account";
import { Bring } from "../pages/Bring";
import { Connect } from "../pages/Connect";
import { DayRoute } from "../pages/DayRoute";
import { Home } from "../pages/Home";
import { Lost } from "../pages/Lost";
import { New } from "../pages/New";
import { Privacy } from "../pages/Privacy";
import { Reply } from "../pages/Reply";
import { Legacy } from "../town/Legacy";
import { Paper } from "../ui/Paper";
import { Mishap } from "./Mishap";

const Docs = lazy(() => import("../docs/Docs"));
const DryRun = lazy(() => import("../pages/shop/DryRun"));

export function Site() {
  const [place] = useLocation();
  if (/^\/(engine\/)?dry-run\/?$/.test(place))
    return (
      <Server>
        <Paper>
          <Mishap place={place}>
            <Suspense>
              <DryRun />
            </Suspense>
          </Mishap>
        </Paper>
      </Server>
    );
  return (
    <Server>
      <Paper>
        <Legacy>
          <Mishap place={place}>
            <Switch>
              <Route path="/" component={Home} />
              <Route path={/^\/(?:demo|day\/(?<id>[a-z0-9]{31,37}))\/?$/} component={DayRoute} />
              <Route path="/new" component={server ? New : Lost} />
              <Route path="/calendar" component={server ? Bring : Lost} />
              <Route path={/^\/connect\/(?<service>calendar|mail)\/?$/} component={server ? Connect : Lost} />
              <Route path="/r/:token" component={server ? Reply : Lost} />
              <Route path="/days" component={Days} />
              <Route path="/sign-in" component={SignIn} />
              <Route path="/callback" component={Callback} />
              <Route path="/privacy" component={Privacy} />
              <Route path="/docs/*?">
                <Suspense>
                  <Docs />
                </Suspense>
              </Route>
              <Route component={Lost} />
            </Switch>
          </Mishap>
        </Legacy>
      </Paper>
    </Server>
  );
}
