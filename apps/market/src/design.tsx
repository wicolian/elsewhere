// Design work only: the same screens on the simulator alone, with no backend and scripted agents. Never deployed.
import { createRoot } from "react-dom/client";
import "@fontsource/dela-gothic-one/latin-400.css";
import "@fontsource/zen-kaku-gothic-new/latin-400.css";
import "@fontsource/zen-kaku-gothic-new/latin-700.css";
import "./styles.css";
import { App } from "./App";
import { useStandIn } from "./market/standin";

const StandIn = () => <App market={useStandIn()} />;
createRoot(document.getElementById("root")!).render(<StandIn />);
