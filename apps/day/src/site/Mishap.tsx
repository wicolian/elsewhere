import { ConvexError } from "convex/values";
import { Component, type ReactNode } from "react";
import { Header } from "../ui/Header";
import { broke } from "./watch";

type Props = { children: ReactNode; /** another place on the site: try again there */ place: string };

/** The server was too slow once, and that is over a moment later. Nobody has to press anything for that. */
const isHiccup = (error: unknown) =>
  error instanceof Error && !(error instanceof ConvexError) && error.message.includes("[CONVEX Q(");
const TRIES = 3,
  REST_MS = 1200,
  /** After this long without one, the next hiccup is the first again. */
  CALM_MS = 15_000;

/** When a page cannot be shown: say why, and offer a way out. */
export class Mishap extends Component<Props, { error: unknown; place: string }> {
  override state = { error: null as unknown, place: this.props.place };
  tries = 0;
  last = 0;
  rest: ReturnType<typeof setTimeout> | undefined;

  static getDerivedStateFromError = (error: unknown) => ({ error });
  static getDerivedStateFromProps = ({ place }: Props, was: { place: string }) =>
    place === was.place ? null : { error: null, place };

  override componentDidCatch(error: unknown) {
    broke(error);
    if (performance.now() - this.last > CALM_MS) this.tries = 0;
    this.last = performance.now();
    if (isHiccup(error) && this.tries++ < TRIES)
      this.rest = setTimeout(() => this.setState({ error: null }), REST_MS * this.tries);
  }
  override componentWillUnmount() {
    clearTimeout(this.rest);
  }

  override render() {
    const { error } = this.state;
    if (error === null) return this.props.children;
    if (isHiccup(error) && this.tries < TRIES)
      return (
        <div className="page">
          <Header />
          <main className="plain" role="status">
            <h1>One moment</h1>
          </main>
        </div>
      );
    const known = error instanceof ConvexError && typeof error.data === "string";
    return (
      <div className="page">
        <Header />
        <main className="plain">
          <h1>{known ? "Nothing to see here." : "That broke, and not on purpose."}</h1>
          <p>
            {known ? String(error.data) : "The page ran into something we did not expect. Your day is safe."}
          </p>
          <a href={known ? "/demo" : location.href} className="go">
            {known ? "Try a sample day" : "Load it again"}
          </a>
        </main>
      </div>
    );
  }
}
