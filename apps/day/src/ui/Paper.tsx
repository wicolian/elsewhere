import type { ReactNode } from "react";

export function Paper({ children }: { children: ReactNode }) {
  return <div className="paper">{children}</div>;
}
