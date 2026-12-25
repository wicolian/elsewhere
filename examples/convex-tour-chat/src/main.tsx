import { StrictMode } from "react";
import ReactDOM from "react-dom/client";
import "./index.css";
import Copy from "./Copy";
import { ConvexProvider, ConvexReactClient } from "convex/react";

const convex = new ConvexReactClient(import.meta.env.VITE_CONVEX_URL);

ReactDOM.createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ConvexProvider client={convex}>
      <Copy />
    </ConvexProvider>
  </StrictMode>,
);
