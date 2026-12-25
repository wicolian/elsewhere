import { Link } from "wouter";
import { useTitle } from "../site/title";
import { Header } from "../ui/Header";

export function Lost() {
  useTitle("Not here");
  return (
    <div className="page">
      <Header />
      <main className="plain">
        <h1>This road goes nowhere.</h1>
        <p>There is no page at this address. The day you were after may have been deleted.</p>
        <Link href="/" className="go">
          Back to the start
        </Link>
      </main>
    </div>
  );
}
