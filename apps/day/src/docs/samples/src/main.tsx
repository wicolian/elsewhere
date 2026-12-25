import { ConvexProvider, ConvexReactClient } from "convex/react";
import { createRoot } from "react-dom/client";
import { SideBySide } from "./Plan";

const convex = new ConvexReactClient(import.meta.env.VITE_CONVEX_URL);
const plan = new URLSearchParams(location.search).get("plan");

createRoot(document.getElementById("root")!).render(
  <ConvexProvider client={convex}>{plan && <SideBySide plan={plan} />}</ConvexProvider>,
);
