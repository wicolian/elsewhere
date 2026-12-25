import { Route, Switch } from "wouter";
import { Demo } from "../pages/Demo";
import { Home } from "../pages/Home";
import { Lost } from "../pages/Lost";
import { Paper } from "../ui/Paper";

export function Site() {
  return (
    <Paper>
      <Switch>
        <Route path="/" component={Home} />
        <Route path="/demo" component={Demo} />
        <Route component={Lost} />
      </Switch>
    </Paper>
  );
}
