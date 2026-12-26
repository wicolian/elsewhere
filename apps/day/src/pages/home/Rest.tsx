// All of the front page below the weekend. It comes after it, so that nobody waits for a whole day to drag one dinner.
import { ForApps } from "./ForApps";
import { Hero } from "./Hero";
import { Moments } from "./Moments";

export default function Rest() {
  return (
    <>
      <Hero />
      <Moments />
      <ForApps />
    </>
  );
}
