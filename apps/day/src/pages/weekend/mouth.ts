// Dad says words that nobody filmed. All his films are one reel, and for every picture of it we know how open his mouth is and
// where his head is (`scripts/reel.py`). So for each moment of his voice there is a picture with the right mouth.
import type { Voice } from "../../live/speech/useVoice";
import { fetchFilm } from "../day/films";

const FILM = "/talk/dad-reel.mp4";
/** What a cut costs, and each step that his head jumps with it. Between them his lips fit, with about one cut a second that nobody sees. */
const CUT = 0.45,
  STEP = 0.1;
/** Quieter than this part of his loudest is no word. */
const QUIET = 0.08;
/** A mouth opens a little before there is a sound. */
const EARLY_S = 0.05;
/** The one before stays under the new one for so long, until that has faded in. */
const FADE_MS = 90;

export type Reel = { fps: number; mouth: number[]; place: number[]; heads: number[][] };
/** From this second of the voice on he is at `film` in the reel. */
export type Piece = { at: number; film: number };

let reel: Promise<Reel> | null = null;
/** Before he needs it. The film is big, so only for whoever is about to talk to him. */
export const loadReel = () => Promise.all([fetchReel(), fetchFilm(FILM)]);
function fetchReel(): Promise<Reel> {
  reel ??= fetch("/talk/dad-reel.json")
    .then((got) => got.json())
    .then(({ mouth, place, ...rest }: Omit<Reel, "mouth" | "place"> & { mouth: string; place: string }) => ({
      ...rest,
      mouth: Array.from(mouth, (one) => ABC.indexOf(one) / 35),
      place: Array.from(place, (one) => ABC.indexOf(one)),
    }));
  reel.catch(() => (reel = null));
  return reel;
}
const ABC = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";

/** Where in the reel he is while he says this. */
export async function piecesFor(sound: ArrayBuffer): Promise<Piece[]> {
  const [reel, heard] = await Promise.all([
    fetchReel(),
    new OfflineAudioContext(1, 1, 16_000).decodeAudioData(sound),
  ]);
  return cut(
    follow(
      wanted(heard.getChannelData(0), Math.round(heard.sampleRate / reel.fps), EARLY_S * reel.fps),
      reel,
    ),
    reel.fps,
  );
}

/** How open his mouth should be, once for every picture. */
export function wanted(wave: Float32Array, step: number, early: number): number[] {
  const loud = Array.from({ length: Math.floor(wave.length / step) }, (_, i) => {
    let sum = 0;
    for (let at = i * step; at < (i + 1) * step; at++) sum += wave[at]! * wave[at]!;
    return Math.sqrt(sum / step);
  });
  const most = [...loud].sort((a, b) => a - b)[Math.floor(loud.length * 0.95)] || 1;
  return loud.map((_, i) => {
    const now = loud[Math.min(loud.length - 1, i + Math.round(early))]! / most;
    return now > QUIET ? Math.min(1, now) ** 0.7 : 0;
  });
}

/** The cheapest way through the reel: a wrong mouth costs, and so does a cut. Gives a picture for every moment. */
export function follow(want: number[], { mouth, place, heads }: Reel): number[] {
  const cuts = heads.map(([x, y]) => heads.map(([u, v]) => CUT + STEP * Math.hypot(x! - u!, y! - v!)));
  const wrong = (is: number, i: number) => (is - mouth[i]!) ** 2;
  let costs = mouth.map((_, i) => wrong(want[0] ?? 0, i));
  const came: Int32Array[] = [];
  for (const is of want.slice(1)) {
    // The cheapest picture in each place his head can be. Whoever cuts leaves from one of those.
    const best = heads.map(() => -1);
    costs.forEach((cost, i) => {
      const before = best[place[i]!]!;
      if (before < 0 || cost < costs[before]!) best[place[i]!] = i;
    });
    const leave = heads.map((_, to) =>
      best.reduce(
        (cheap, i, from) => {
          const cost = costs[i]! + cuts[from]![to]!;
          return cost < cheap.cost ? { cost, i } : cheap;
        },
        { cost: Infinity, i: 0 },
      ),
    );
    const from = new Int32Array(mouth.length);
    costs = mouth.map((_, i) => {
      const goOn = i ? costs[i - 1]! : Infinity;
      const jump = leave[place[i]!]!;
      from[i] = goOn <= jump.cost ? i - 1 : jump.i;
      return Math.min(goOn, jump.cost) + wrong(is, i);
    });
    came.push(from);
  }
  let at = costs.indexOf(Math.min(...costs));
  const way = [at];
  for (const from of came.reverse()) way.push((at = from[at]!));
  return way.reverse();
}

function cut(way: number[], fps: number): Piece[] {
  return way.flatMap((film, i) =>
    i && film === way[i - 1]! + 1 ? [] : [{ at: i / fps, film: (film + 0.5) / fps }],
  );
}

/** A mouth can wait this long for its pictures. After that nobody believes it any more. */
export const soon = <T>(it: Promise<T>) =>
  Promise.race([it.catch(() => null), new Promise<null>((ok) => setTimeout(() => ok(null), 500))]);

type Stage = {
  /** The two films on top of each other, and which one is in front */
  films: (HTMLVideoElement | null)[];
  front(): 0 | 1;
  bring(which: 0 | 1): void;
};
/** Plays the pieces next to the voice, each time in the film behind, which then comes to the front. Gives back how to stop that. */
export async function mouthOf(pieces: Piece[], voice: Voice, stage: Stage): Promise<() => void> {
  const src = await fetchFilm(FILM);
  const get = (node: HTMLVideoElement | null | undefined, piece: Piece | undefined) => {
    if (!node || !piece) return;
    node.pause();
    node.muted = true;
    node.loop = false;
    node.playbackRate = 1;
    if (node.src !== src) node.src = src;
    node.currentTime = piece.film;
  };
  const behind = () => (stage.front() ? 0 : 1);
  let is = -1;
  let later: ReturnType<typeof setTimeout> | undefined;
  const at = () => pieces.findLastIndex((one) => one.at <= voice.now());
  get(stage.films[behind()], pieces[Math.max(0, at())]);
  const timer = setInterval(() => {
    const now = at(),
      piece = pieces[now];
    if (!piece || !voice.now()) return;
    if (now !== is) {
      clearTimeout(later);
      const which = behind(),
        node = stage.films[which];
      if (!node) return;
      // Late, so this is not the one that stands ready.
      if (now !== is + 1 || node.src !== src) get(node, piece);
      is = now;
      node.play().catch(() => {});
      stage.bring(which);
      later = setTimeout(() => get(stage.films[behind()], pieces[now + 1]), FADE_MS);
      return;
    }
    const node = stage.films[stage.front()];
    if (!node || node.seeking) return;
    const late = piece.film + voice.now() - piece.at - node.currentTime;
    if (Math.abs(late) > 0.3) node.currentTime += late;
    else node.playbackRate = Math.abs(late) > 0.04 ? 1 + Math.sign(late) * 0.15 : 1;
  }, 25);
  return () => {
    clearInterval(timer);
    clearTimeout(later);
    stage.films.forEach((node) => node && (node.playbackRate = 1));
  };
}
