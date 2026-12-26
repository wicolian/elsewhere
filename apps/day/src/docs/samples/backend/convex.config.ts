import { defineApp } from "convex/server";
import elsewhere from "convex-elsewhere/convex.config";

const app = defineApp();
app.use(elsewhere);
export default app;
