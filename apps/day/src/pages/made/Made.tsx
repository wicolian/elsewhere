import { TEMPERS } from "day-rules";
import { useEffect, useRef } from "react";
import { Link } from "wouter";
import { CAST } from "../../../convex/talk/cast";
import { LINES } from "../../../convex/weekend/lines";
import { useTitle } from "../../site/title";
import { Footer } from "../../ui/Footer";
import { Header } from "../../ui/Header";
import { filmOf } from "../day/pitches";
import { wordsOf } from "../day/Talk";
import { Bill, receipt } from "./Bill";
import dad from "./dad.webp";
import first from "./first.webp";
import strip from "./reel.webp";
import { usePlayer, type Player } from "./usePlayer";
import "./made.css";

const people = ["jo", "maya", "noor", "omar", "sam", "kit", "lena", "mum"] as const;
type Take = { path: string; says: string };
type Toy = { name: string; lines: Take[] };
const cast: Toy[] = [
  {
    name: "Dad",
    lines: (["early", "late", "swim", "football", "again"] as const).map((line) => ({
      path: `talk/show-${line}`,
      says: LINES[line].says,
    })),
  },
  ...TEMPERS.map(({ key, name }) => ({
    name,
    lines: [
      { path: `crew/${key}`, says: CAST[key].creed },
      ...Object.values(CAST[key].to).flatMap((says) => {
        const film = filmOf(key, says);
        return film ? [{ path: film.slice(1, -4), says }] : [];
      }),
    ],
  })),
  { name: "Leo’s school", lines: [{ path: "talk/school", says: wordsOf("school") }] },
  ...people.map((person) => ({
    name: person[0]!.toUpperCase() + person.slice(1),
    lines: (["yes", "no"] as const).map((answer) => ({
      path: `talk/${person}-${answer}`,
      says: wordsOf(`${person}-${answer}`),
    })),
  })),
];

function Portrait({ toy, player }: { toy: Toy; player: Player }) {
  const { name, lines } = toy;
  const index = lines.findIndex((line) => player.current?.id === line.path);
  const selected = index >= 0;
  const { path, says } = lines[Math.max(0, index)]!;
  const next = lines[(index + 1) % lines.length]!.path;
  const film = useRef<HTMLVideoElement>(null);
  const caption = useRef<HTMLDivElement>(null);
  const active = player.active(path);
  useEffect(() => {
    if (selected) {
      film.current?.parentElement?.scrollIntoView({ block: "nearest" });
      caption.current?.scrollIntoView({ block: "nearest" });
    }
  }, [selected, index]);
  return (
    <>
      <button
        className="toy-portrait"
        aria-label={`${active ? "Stop" : "Play"} ${name}`}
        onClick={() => player.film(path, path, film.current!)}
      >
        <span className="toy-frame">
          <img src={`/${lines[0]!.path}.webp`} alt="" width="240" height="240" loading="lazy" />
          <video ref={film} playsInline preload="none" aria-hidden="true" hidden={!active} />
          <span className="toy-control" aria-hidden="true" data-stop={active} />
        </span>
        {name}
      </button>
      {selected && (
        <div className="toy-caption" ref={caption}>
          <div role="status">
            <p>“{says}”</p>
            <small>
              {player.status(path) ?? receipt(path) ?? "We couldn’t match this take to a single job."}
            </small>
          </div>
          {lines.length > 1 && (
            <button className="secondary" onClick={() => player.film(next, next, film.current!)}>
              {next.endsWith("-yes") ? "Hear yes" : next.endsWith("-no") ? "Hear no" : "Another line"}
            </button>
          )}
        </div>
      )}
    </>
  );
}

function Dad({ player }: { player: Player }) {
  const film = useRef<HTMLVideoElement>(null);
  const marker = useRef<HTMLSpanElement>(null);
  const cutting = player.active("reel");
  const showing = player.active("choir") || player.active("voice");
  useEffect(() => {
    if (showing) film.current?.closest(".toy-step")?.scrollIntoView({ block: "nearest" });
    if (cutting) marker.current?.closest(".toy-step")?.scrollIntoView({ block: "nearest" });
  }, [cutting, showing]);
  useEffect(() => {
    if (!cutting || player.front === undefined) return;
    const node = player.films.current[player.front]!;
    const mark = marker.current!;
    const move = () => {
      if (node.duration) mark.style.left = `${(100 * node.currentTime) / node.duration}%`;
    };
    move();
    node.addEventListener("timeupdate", move);
    return () => node.removeEventListener("timeupdate", move);
  }, [cutting, player.front, player.films]);
  return (
    <section className="toy-story">
      <h2>How Dad got his voice</h2>
      <div className="toy-step">
        <div className="toy-frame">
          <img
            src={dad}
            width="480"
            height="480"
            loading="lazy"
            alt="Dad’s original portrait outside the café"
          />
          <video ref={film} playsInline preload="none" hidden={!player.active("choir")} aria-hidden="true" />
        </div>
        <div>
          <h3>One picture, one line</h3>
          <p>ElevenLabs read this line. Hedra made Dad say it from one picture and that recording.</p>
          <p className="toy-quote">“{LINES.choir.says}”</p>
          <div className="toy-actions">
            <button
              className="secondary"
              onClick={() => player.film("voice", "talk/show-choir", film.current!)}
            >
              {player.active("voice") ? "Stop voice" : "Hear the voice"}
            </button>
            <button className="go" onClick={() => player.film("choir", "talk/show-choir", film.current!)}>
              {player.active("choir") ? "Stop film" : "Play the film"}
            </button>
          </div>
          <small role="status">
            {player.status("choir") ?? player.status("voice") ?? receipt("talk/show-choir")}
          </small>
        </div>
      </div>
      <div className="toy-step" id="new-lines">
        <div className="toy-frame">
          <img src="/talk/show-early.webp" alt="" width="480" height="480" loading="lazy" />
          {([0, 1] as const).map((i) => (
            <video
              key={i}
              ref={(node) => {
                player.films.current[i] = node;
              }}
              muted
              playsInline
              preload="none"
              aria-hidden="true"
              hidden={!cutting || player.front !== i}
            />
          ))}
        </div>
        <div>
          <h3>What if you type something new?</h3>
          <p>
            Nobody filmed his reply. We joined 17 Dad films into one silent reel. For each moment of his new
            voice, your browser picks a mouth that fits. It follows his glasses to keep his head steady.
          </p>
          <div className="toy-strip">
            <img src={strip} width="1056" height="88" loading="lazy" alt="Twelve frames from Dad’s reel" />
            <span ref={marker} hidden={!cutting || player.front === undefined} />
          </div>
          <p className="toy-quote">“{LINES.early.says}”</p>
          <button className="go" onClick={player.reel}>
            {cutting ? "Stop reel" : "Try the reel"}
          </button>
          <small role="status">
            {player.status("reel") ?? "This uses a saved voice. Watch the mark jump between takes."}
          </small>
        </div>
      </div>
    </section>
  );
}

export default function Made() {
  useTitle("How the toys were made");
  const player = usePlayer();
  // The page comes after its address, so nobody has gone to the part that the address names.
  useEffect(() => {
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  }, []);
  return (
    <>
      <Header />
      <main className="toy-studio">
        <h1>How the toys were made</h1>
        <p className="toy-lead">
          Tap a toy to hear it talk. <a href="#cost">What did 71 Hedra films cost?</a>
        </p>
        <div className="toy-wall">
          {cast.map((toy) => (
            <Portrait key={toy.name} toy={toy} player={player} />
          ))}
        </div>
        <Dad player={player} />
        <Bill />
        <section className="toy-cuts">
          <h2>What didn’t work</h2>
          <div className="toy-pair">
            <img
              src={first}
              alt="The first station master in round glasses"
              width="120"
              height="120"
              loading="lazy"
            />
            <img
              src="/crew/keep.webp"
              alt="His new face with a cap and a big moustache"
              width="120"
              height="120"
              loading="lazy"
            />
          </div>
          <p>
            Six speeches started with “I have a plan.” We gave each toy its own lines. The station master
            traded his glasses for a cap. We cut his first introduction and two more takes of his speeches.
            Nine cuts in all.
          </p>
          <p>
            We asked for updates too often. Hedra told us to slow down. The films finished anyway. No job in
            the log failed.
          </p>
          <Link className="go" href="/">
            Talk to Dad
          </Link>
        </section>
      </main>
      <Footer />
    </>
  );
}
