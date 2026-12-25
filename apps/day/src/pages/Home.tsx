import { useEffect, useState } from "react";
import { useTitle } from "../site/title";
import { Footer } from "../ui/Footer";
import { Header } from "../ui/Header";
import { Hero } from "./home/Hero";
import { Moments, type SampleFilm } from "./home/Moments";
import { ForApps } from "./home/ForApps";

export function Home() {
  useTitle("Elsewhere");
  const [film, set] = useState<SampleFilm>({ days: [], letter: "" });
  useEffect(() => {
    const worker = new Worker(new URL("./home/sample.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }: MessageEvent<SampleFilm>) => {
      set(data);
      worker.terminate();
    };
    return () => worker.terminate();
  }, []);
  return (
    <div className="home">
      <Header home />
      <main>
        <Hero days={film.days} />
        <Moments {...film} />
        <ForApps />
      </main>
      <Footer />
    </div>
  );
}
