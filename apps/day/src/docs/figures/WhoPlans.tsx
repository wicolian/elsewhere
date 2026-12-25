import { useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";

/** Who plans on this very site at this moment. It is asked for, because a page would soon be wrong about it. */
export function WhoPlans() {
  const hasModel = useQuery(api.words.read.helped);
  if (hasModel === undefined) return null;
  return hasModel
    ? "On this site a model is switched on right now, so all eight are AI agents."
    : "On this site no model is switched on right now, so plain rules make all eight.";
}
