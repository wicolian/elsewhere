import { useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";

/** Who plans on this very site at this moment. It is asked for, because a page would soon be wrong about it. */
export function WhoPlans() {
  const planners = useQuery(api.ask.planners);
  if (!planners) return null;
  if (planners.live)
    return "On this site a model is switched on right now, so all eight are AI agents. When another plan does better at what a planner stands for, fixed rules can make it a new one, and the plan says so.";
  return planners.earlier
    ? `On this site no model is switched on right now. For the sample days you see plans that ${planners.earlier} made earlier, played again in new worlds, and for a day of your own plain rules make all eight.`
    : "On this site no model is switched on right now, so plain rules make all eight.";
}
