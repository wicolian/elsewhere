import { useEffect, useRef } from "react";
import { Link, useLocation } from "wouter";
import "../styles/docs.css";
import { useTitle } from "../site/title";
import { Footer } from "../ui/Footer";
import { Header } from "../ui/Header";
import { Find } from "./Find";
import "./figures/figures.css";
import { Menu, PageList } from "./Menu";
import { OnThisPage } from "./OnThisPage";
import { PAGES } from "./pages";
import { parts } from "./parts";
import { REPOSITORY } from "./site";

export default function Docs() {
  const [place] = useLocation();
  const path = place.replace(/\/$/, "");
  const at = PAGES.findIndex((page) => page.path === path);
  const page = PAGES[at];
  useTitle(page?.name ?? "Not in the docs");
  const main = useArrival(path);

  return (
    <div className="page docs">
      <a href="#words" className="skip">
        Skip to the words
      </a>
      <Header>{REPOSITORY && <a href={REPOSITORY}>Code</a>}</Header>
      <div className="desk">
        <div className="doc-rail">
          <Find />
          <Menu here={path} />
          <nav className="pages" aria-label="Docs">
            <PageList here={path} />
          </nav>
        </div>
        <main id="words" tabIndex={-1} ref={main}>
          {page ? <page.Words components={parts} /> : <NoSuchPage />}
          {page && <Onward before={PAGES[at - 1]} after={PAGES[at + 1]} />}
        </main>
        {page && <OnThisPage key={page.path} sections={page.sections} />}
      </div>
      <Footer />
    </div>
  );
}

/**
 * Opens a page at its top, or at the part its address names. The Back button is left alone, so it returns to the line you
 * left. After a step inside the docs, a screen reader goes on from the words and not from the old link.
 */
function useArrival(path: string) {
  const main = useRef<HTMLElement>(null);
  const previous = useRef(path);
  const back = useRef(false);
  useEffect(() => {
    const going = () => void (back.current = true);
    addEventListener("popstate", going);
    return () => removeEventListener("popstate", going);
  }, []);
  useEffect(() => {
    const anchor = location.hash.slice(1);
    let part = document.getElementById(anchor);
    try {
      part ??= document.getElementById(decodeURIComponent(anchor));
    } catch {
      // A pasted URL may end halfway through an escaped character.
    }
    if (!back.current) part ? part.scrollIntoView() : window.scrollTo(0, 0);
    back.current = false;
    if (path !== previous.current) main.current?.focus({ preventScroll: true });
    previous.current = path;
  }, [path]);
  return main;
}

function Onward({ before, after }: { before?: (typeof PAGES)[number]; after?: (typeof PAGES)[number] }) {
  return (
    <nav className="onward" aria-label="Next and previous">
      {before && (
        <Link href={before.path} rel="prev">
          <span>Before this</span> {before.name}
        </Link>
      )}
      {after && (
        <Link href={after.path} rel="next">
          <span>Next</span> {after.name}
        </Link>
      )}
    </nav>
  );
}

function NoSuchPage() {
  return (
    <>
      <h1>The docs have no page here.</h1>
      <p>
        It may have moved. Look in the menu, find it by a word, or{" "}
        <Link href="/docs">start at the front</Link>.
      </p>
    </>
  );
}
