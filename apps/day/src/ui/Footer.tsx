import { Link } from "wouter";
import { server } from "../live/account";
export function Footer() {
  return (
    <footer className="foot">
      <nav aria-label="More">
        <Link href="/">Elsewhere</Link>
        <Link href="/demo">Try a sample day</Link>
        {server && <Link href="/new">Use my own day</Link>}
        {server && <Link href="/team">With a team</Link>}
        <Link href="/docs">How it works</Link>
        <Link href="/dry-run">For builders</Link>
        <Link href="/docs/numbers">What we measured</Link>
        <Link href="/privacy">Privacy</Link>
      </nav>
      <p>Made for Convex Build Break</p>
    </footer>
  );
}
