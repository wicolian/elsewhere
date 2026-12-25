import "@fontsource/dela-gothic-one/latin-400.css";
import "@fontsource/zen-kaku-gothic-new/latin-400.css";
import "@fontsource/zen-kaku-gothic-new/latin-700.css";
import "./styles/base.css";
import "./styles/day.css";
import "./styles/home.css";
import "./styles/pages.css";
import "./styles/new.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Site } from "./site/Site";
import { reached } from "./site/count";
import { watch } from "./site/watch";

watch();
reached(location.pathname.startsWith("/docs") ? "read the docs" : "came in");

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Site />
  </StrictMode>,
);
