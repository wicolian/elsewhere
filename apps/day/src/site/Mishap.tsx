import { ConvexError } from "convex/values";
import { Component, type ReactNode } from "react";
import { Header } from "../ui/Header";
import { broke } from "./watch";

type Props = { children: ReactNode; /** another place on the site: try again there */ place: string };

/** When a page cannot be shown: say why, and offer a way out. */
export class Mishap extends Component<Props, { error: unknown; place: string }> {
  override state = { error: null as unknown, place: this.props.place };

  static getDerivedStateFromError = (error: unknown) => ({ error });
  static getDerivedStateFromProps = ({ place }: Props, was: { place: string }) =>
    place === was.place ? null : { error: null, place };

  override componentDidCatch(error: unknown) {
    broke(error);
  }

  override render() {
    const { error } = this.state;
    if (error === null) return this.props.children;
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
