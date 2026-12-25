import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();
crons.interval("delete days nobody comes back to", { hours: 1 }, internal.sweep.run, {});
export default crons;
