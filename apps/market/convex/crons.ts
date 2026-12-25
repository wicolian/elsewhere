import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();
crons.interval("clear away old cities", { hours: 1 }, internal.sweep.run, {});
export default crons;
