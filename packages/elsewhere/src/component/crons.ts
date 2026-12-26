import { cronJobs } from "convex/server";
import { internal } from "./_generated/api.js";

const crons = cronJobs();
crons.interval("forget worlds that closed a week ago", { hours: 24 }, internal.sweep.forget, {});
crons.interval("forget agents whose address ran out", { hours: 24 }, internal.guests.forget, {});
export default crons;
