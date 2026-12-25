import { Link } from "wouter";

export function Footer() {
  return (
    <footer className="foot">
      <nav aria-label="More">
        <Link href="/demo">Break a day</Link>
        <Link href="/new">Use my own day</Link>
        <Link href="/docs">Docs</Link>
        <Link href="/docs/numbers">What we measured</Link>
        <Link href="/privacy">Privacy</Link>
      </nav>
      <p>Made for Convex Build Break, December 2026.</p>
    </footer>
  );
}
