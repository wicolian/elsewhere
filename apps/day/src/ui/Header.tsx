import type { ReactNode } from "react";
import { Link } from "wouter";
import { useAccount } from "../live/account";

export function Mark() {
  return (
    <svg viewBox="0 0 40 40" width="34" height="34" fill="currentColor" aria-hidden="true">
      {Array.from({ length: 8 }, (_, i) => (
        <rect key={i} x="17" y=".8" width="6" height="13.7" rx="3" transform={`rotate(${45 * i} 20 20)`} />
      ))}
    </svg>
  );
}

export function Header({ children, home = false }: { children?: ReactNode; home?: boolean }) {
  const { state } = useAccount();
  return (
    <header className="top">
      <Link className="brand" href="/" aria-label="Elsewhere, home">
        <Mark />
        Elsewhere
      </Link>
      {home && (
        <span className="made">
          <Link href="/docs/engine">Made with Convex</Link>
          <Link href="/made">Filmed with Hedra</Link>
        </span>
      )}
      <nav aria-label="Site">
        {children}
        <Link href="/docs">How it works</Link>
        {state === "in" ? (
          <Link href="/days">Your days</Link>
        ) : state === "out" ? (
          <Link href="/sign-in">Sign in</Link>
        ) : null}
      </nav>
    </header>
  );
}
