// Instead of a weekend: what is the matter, and the way on.
import type { ReactNode } from "react";

export function Calm({ says, under, children }: { says: string; under?: string; children: ReactNode }) {
  return (
    <div className="weekend-calm">
      <h1>{says}</h1>
      {under && <p>{under}</p>}
      {children}
    </div>
  );
}
