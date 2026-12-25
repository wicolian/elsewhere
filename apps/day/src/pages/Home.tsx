import { useTitle } from "../site/title";
import { Footer } from "../ui/Footer";
import { Header } from "../ui/Header";
import { AskNow } from "./home/AskNow";
import { Checked } from "./home/Checked";
import { ForApps } from "./home/ForApps";
import { Held } from "./home/Held";
import { Hero } from "./home/Hero";
import { Walkable } from "./home/Walkable";

export function Home() {
  useTitle("Elsewhere");
  return (
    <div className="page home">
      <Header />
      <main>
        <Hero />
        <Walkable />
        <Held />
        <Checked />
        <ForApps />
        <AskNow />
      </main>
      <Footer />
    </div>
  );
}
