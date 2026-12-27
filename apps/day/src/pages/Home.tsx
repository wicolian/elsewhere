import { lazy, Suspense, useEffect, useState } from "react";
import { server } from "../live/account";
import { useTitle } from "../site/title";
import { Footer } from "../ui/Footer";
import { Header } from "../ui/Header";
import { Own } from "./weekend/Own";

const loadRest = () => import("./home/Rest");
const Rest = lazy(loadRest);

/** For whoever would rather look first. The game stays the first thing on the page. */
const FILM = "https://youtu.be/g2OKwJmLfkc";

/** Everything the first screen needs goes first. A page that is slow to get there still brings the rest by itself. */
const LATEST_MS = 4000;
function useIsTime(isFirstThere: boolean): boolean {
  const [is, set] = useState(!server);
  useEffect(() => {
    if (is) return;
    const come = () => set(true);
    const timer = setTimeout(come, isFirstThere ? 0 : LATEST_MS);
    addEventListener("scroll", come, { once: true, passive: true });
    return () => {
      clearTimeout(timer);
      removeEventListener("scroll", come);
    };
  }, [is, isFirstThere]);
  return is;
}

export function Home() {
  useTitle("Elsewhere");
  const [isReady, ready] = useState(false);
  const isTime = useIsTime(isReady);
  const room = <div className="rest-room" />;
  return (
    <div className="home weekend-page">
      <Header home />
      <main>
        {server && <Own shut={<h1 className="unseen">Elsewhere</h1>} onReady={() => ready(true)} />}
        <a className="to-film" href={FILM} target="_blank" rel="noreferrer">
          Watch the film, 1:38
        </a>
        {isTime ? (
          <Suspense fallback={room}>
            <Rest />
          </Suspense>
        ) : (
          room
        )}
      </main>
      <Footer />
    </div>
  );
}
