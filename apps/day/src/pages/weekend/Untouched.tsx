// Drawn while the site is built too, so these are plain links.
/** Before anything has happened. */
export const Untouched = () => <p>A made-up weekend. Nothing is sent.</p>;
/** On a phone the top of the page has no room to say what it is made with. */
export const MadeOf = () => (
  <span className="made-of">
    <a href="/docs/engine">Made with Convex</a>
    <a href="/made">Filmed with Hedra</a>
  </span>
);
