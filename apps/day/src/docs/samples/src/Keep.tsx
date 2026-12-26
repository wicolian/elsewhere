import { useMutation, useWorld } from "convex-elsewhere/react";
import { api } from "../backend/_generated/api";

/** Works wherever it stands: outside of a <World> there is nothing to keep. */
export function Keep() {
  const id = useWorld();
  const keep = useMutation(api.plans.keep);
  if (id === null) return null;
  return <button onClick={() => keep({ id })}>Make it real</button>;
}
