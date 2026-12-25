import { useState } from "react";
import { useLocation } from "wouter";
import type { Given } from "../New";

export function AskNow() {
  const [text, setText] = useState("");
  const [, go] = useLocation();
  return (
    <section className="part now">
      <h2>So, what went wrong today?</h2>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          // In the history entry and not in the address, so nobody's day ends up in a log.
          go("/new", { state: { said: text.trim(), start: true } satisfies Given });
        }}
      >
        <textarea
          value={text}
          onChange={(event) => setText(event.target.value)}
          rows={2}
          maxLength={1200}
          aria-label="Your day, and what went wrong"
          placeholder="Dentist at 10, client call at 11 with Priya, pick up Sam at 3. The car just died."
        />
        <button type="submit" className="go">
          Fix my day
        </button>
      </form>
      <p>No account needed. A day you type is deleted two days after you last open it.</p>
    </section>
  );
}
