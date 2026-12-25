import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();
crons.interval("delete days nobody comes back to", { hours: 1 }, internal.sweep.run, {});
crons.interval("hand back the lines nobody uses", { hours: 1 }, internal.phone.phones.tidy, {});
crons.interval("close the shops of an hour ago", { minutes: 20 }, internal.shop.sweep.run, {});
export default crons;
