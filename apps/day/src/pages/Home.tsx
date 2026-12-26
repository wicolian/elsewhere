import { film } from "virtual:examples";
import { useTitle } from "../site/title";
import { Footer } from "../ui/Footer";
import { Header } from "../ui/Header";
import { Hero } from "./home/Hero";
import { Moments } from "./home/Moments";
import { ForApps } from "./home/ForApps";

export function Home() {
  useTitle("Elsewhere");
  return (
    <div className="home">
      <Header home />
      <main>
        <Hero days={film.days} />
        <Moments letter={film.letter} />
        <ForApps />
      </main>
      <Footer />
    </div>
  );
}
