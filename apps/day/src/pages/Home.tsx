import { useState } from "react";
import { server } from "../live/account";
import { useTitle } from "../site/title";
import { Footer } from "../ui/Footer";
import { Header } from "../ui/Header";
import { ForApps } from "./home/ForApps";
import { Hero } from "./home/Hero";
import { Moments } from "./home/Moments";
import { Own } from "./weekend/Own";

export function Home() {
  useTitle("Elsewhere");
  return (
    <div className="home weekend-page">
      <Header home />
      <main>
        {server && <Own shut={<h1 className="unseen">Elsewhere</h1>} />}
        <Hero />
        <Moments />
        <ForApps />
      </main>
      <Footer />
    </div>
  );
}
