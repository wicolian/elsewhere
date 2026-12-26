import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();
crons.interval("delete days nobody comes back to", { hours: 1 }, internal.sweep.run, {});
crons.interval("hand back the lines nobody uses", { hours: 1 }, internal.phone.phones.tidy, {});
crons.interval("close the shops of an hour ago", { minutes: 20 }, internal.shop.sweep.run, {});
crons.interval("look into the calendars that are followed", { minutes: 3 }, internal.google.sync.poll, {});
crons.interval("stay awake for the next visitor", { minutes: 4 }, internal.awake.keep, {});
crons.interval("count the money that came back", { minutes: 1 }, internal.purse.count, {});
export default crons;
