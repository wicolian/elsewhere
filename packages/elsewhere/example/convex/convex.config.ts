import { defineApp } from "convex/server";
import elsewhere from "convex-elsewhere/convex.config";
import tally from "./tally/convex.config";

const app = defineApp();
app.use(elsewhere);
app.use(tally);
export default app;
