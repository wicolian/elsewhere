/** Steps in a second. */
const FINE = 50;
/** A mouth does not close between two words that follow each other at once. */
const GAP_S = 0.14;

/** A silence shorter than this is only a breath, and the mouth goes on. */
const PAUSE_S = 0.22;

/** When somebody speaks in a sound or a film. */
export type Speech = {
  at(second: number): boolean;
  /** When they speak again */
  next(second: number): number;
  /** The nearest moment with a closed mouth */
  rest(second: number): number;
};

/** Listens to the whole of it before it plays. Nothing is routed through here, so a browser that cannot do this still plays it. */
export async function speechIn(sound: Blob): Promise<Speech> {
  const { sampleRate, duration, ...heard } = await new OfflineAudioContext(1, 1, 44100)
    .decodeAudioData(await sound.arrayBuffer())
    .then((got) => ({ sampleRate: got.sampleRate, duration: got.duration, wave: got.getChannelData(0) }));
  const step = Math.floor(sampleRate / FINE);
  const loud = Array.from({ length: Math.ceil(heard.wave.length / step) }, (_, i) =>
    Math.sqrt(heard.wave.subarray(i * step, (i + 1) * step).reduce((sum, x) => sum + x * x, 0) / step),
  );
  return speechOf(loud, duration);
}

/** `loud`: how loud it is, FINE times a second. */
export function speechOf(loud: number[], duration: number): Speech {
  const least = [...loud].sort((a, b) => a - b)[Math.floor(loud.length * 0.9)]! * 0.12;
  const speaks = loud.map((x) => x > least);
  let last = -Infinity;
  speaks.forEach((is, i) => {
    if (!is) return;
    if (i - last <= GAP_S * FINE) speaks.fill(true, last, i);
    last = i;
  });
  const at = (second: number) => speaks[Math.floor(second * FINE)] ?? false;
  return {
    at,
    next(second) {
      const from = Math.floor(second * FINE);
      const there = speaks.indexOf(true, from);
      return there < 0 ? Infinity : there / FINE;
    },
    rest(second) {
      const from = Math.floor(second * FINE);
      // In the middle of a silence and not at its edge, where the mouth is still on its way.
      const isStill = (i: number) => [-2, 0, 2].every((by) => speaks[i + by] === false);
      const near = speaks.map((_, i) => i).filter(isStill);
      const best = near.reduce((a, b) => (Math.abs(b - from) < Math.abs(a - from) ? b : a), near[0] ?? 0);
      return Math.min(best / FINE, duration);
    },
  };
}

type Voice = { now(): number; sound(): Blob | null };
/** Lets a film of a talking toy move its mouth only while the voice speaks. Gives back how to stop that. */
export function moveLips(node: HTMLVideoElement, voice: Voice): () => void {
  let timer: ReturnType<typeof setInterval> | undefined;
  let gone = false;
  const sound = voice.sound();
  if (sound)
    Promise.all([
      speechIn(sound),
      fetch(node.src)
        .then((got) => got.blob())
        .then(speechIn),
    ]).then(
      ([says, films]) => {
        if (gone) return;
        timer = setInterval(() => {
          // A breath early: a mouth opens before there is a sound.
          const now = voice.now() + 0.05;
          if (says.at(now)) {
            if (!films.at(node.currentTime)) {
              const next = films.next(node.currentTime);
              node.currentTime = next === Infinity ? films.next(0) : next;
            }
            if (node.paused) node.play().catch(() => {});
          } else if (!node.paused && says.next(now) - now > PAUSE_S) {
            node.pause();
            node.currentTime = films.rest(node.currentTime);
          }
        }, 30);
      },
      // It goes on moving, like before.
      () => {},
    );
  return () => {
    gone = true;
    clearInterval(timer);
  };
}

/** Keeps a film that was made with this very voice next to it: a busy phone lets pictures fall behind the sound. */
export function keepUp(node: HTMLVideoElement, voice: Voice): () => void {
  const timer = setInterval(() => {
    const late = voice.now() - node.currentTime;
    if (node.ended || !voice.now()) return;
    if (Math.abs(late) > 0.35) node.currentTime += late;
    else node.playbackRate = Math.abs(late) > 0.04 ? 1 + Math.sign(late) * 0.12 : 1;
  }, 200);
  return () => {
    clearInterval(timer);
    node.playbackRate = 1;
  };
}
