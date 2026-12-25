import type { ReactNode } from "react";
import { Link } from "wouter";
import { useAccount } from "../live/account";

/** The mark is a road that leaves the sheet. */
export const Mark = () => (
  <svg viewBox="0 0 32 32" width="28" height="28" aria-hidden="true">
    <rect width="32" height="32" rx="3" fill="var(--ink)" />
    <path
      d="M4 8h15a5 5 0 0 1 0 10h-6a4 4 0 0 0 0 8h19"
      fill="none"
      stroke="var(--paper-lit)"
      strokeWidth="5"
    />
    <path d="M13 18a4 4 0 0 0 0 8h19" fill="none" stroke="var(--pink-lit)" strokeWidth="5" />
  </svg>
);

export function Header({ children }: { children?: ReactNode }) {
  const { state } = useAccount();
  return (
    <header className="top">
      <Link href="/" className="brand" aria-label="Elsewhere, home">
        <Mark /> Elsewhere
      </Link>
      <nav aria-label="Site">
        {children}
        <Link href="/docs">Docs</Link>
        {state === "in" ? <Link href="/days">Your days</Link> : <Link href="/sign-in">Sign in</Link>}
      </nav>
    </header>
  );
}
