import { createRoot } from "react-dom/client";
import { ConvexProvider, ConvexReactClient } from "convex/react";
import "@fontsource/dela-gothic-one/latin-400.css";
import "@fontsource/zen-kaku-gothic-new/latin-400.css";
import "@fontsource/zen-kaku-gothic-new/latin-700.css";
import "./styles.css";
import { App } from "./App";
import { useLiveMarket } from "./market/live";

const convex = new ConvexReactClient(import.meta.env.VITE_CONVEX_URL);
const Live = () => <App market={useLiveMarket()} />;

createRoot(document.getElementById("root")!).render(<ConvexProvider client={convex}><Live /></ConvexProvider>);
