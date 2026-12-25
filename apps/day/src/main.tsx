import "@fontsource-variable/dm-sans";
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
