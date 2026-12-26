import { clock } from "day-rules";
import type { PointerEvent, ReactNode } from "react";
import { GREEN, type Mate, type Spot } from "./places";

type Props = {
  spots: readonly Spot[];
  mates: readonly Mate[];
  /** Places where something does not work. */
  bad?: ReadonlySet<string>;
  minute: number;
  picked?: string | null;
  pick?(who: string): void;
  onPoint?(at: { x: number; y: number }): void;
  children?: ReactNode;
};

/** Everybody in one small town. A toy walks to where its day says it is. */
export function Town({ spots, mates, bad, minute, picked, pick, onPoint, children }: Props) {
  const point = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    onPoint?.({ x: (event.clientX - box.left) / box.width, y: (event.clientY - box.top) / box.height });
  };
  return (
    <>
      <div className="one-town" onPointerMove={onPoint && point} onPointerDown={onPoint && point}>
        <Ground />
        {SCENERY.map(([toy, x, y, size], i) => (
          <Toy key={i} toy={toy} x={x} y={y} size={size} />
        ))}
        <Toy toy={GREEN.toy} x={41} y={46.5} size={0.75} />
        <span className="place" style={{ left: "67%", top: "57%" }}>
          {GREEN.name}
        </span>
        {spots.map(({ key, name, toy, x, y }) => (
          <div key={key}>
            <Toy toy={toy} x={x} y={y - 7} frame={bad?.has(key) ? 2 : 0} />
            <span className={"place" + (bad?.has(key) ? " bad" : "")} style={{ left: `${x}%`, top: `${y}%` }}>
              {name}
            </span>
          </div>
        ))}
        {placed(spots, mates).map(({ mate, isCrowd, x, y }) => (
          <button
            type="button"
            key={mate.key}
            className={
              `mate is-${mate.is}` +
              (mate.bad ? " bad" : "") +
              (picked === mate.key ? " picked" : "") +
              (isCrowd ? " crowd" : "")
            }
            style={{ left: `${x}%`, top: `${y}%`, zIndex: 20 + Math.round(y) }}
            disabled={!pick}
            aria-pressed={pick && picked === mate.key}
            aria-label={`${mate.name}: ${mate.says}`}
            onClick={() => pick?.(mate.key)}
          >
            <Sprite toy={"person" + (mate.ink % 7)} frame={mate.bad ? 2 : mate.is === "out" ? 1 : 0} />
            <b>{mate.name}</b>
          </button>
        ))}
        <div className="dusk" style={{ opacity: dusk(minute) }} />
        {children}
      </div>
      {/* On a phone the hours are far below, so the time stands under the town. */}
      <time className="town-clock" aria-hidden="true">
        {clock(minute)}
      </time>
    </>
  );
}

/** More than this at one place stand closer together, and their names are read in the rows of hours. */
const CROWD = 6,
  CROWD_ON_GREEN = 10;

/** Whoever is at the same place stands next to each other, in the order of the team. */
function placed(spots: readonly Spot[], mates: readonly Mate[]) {
  const groups = new Map<string, Mate[]>();
  for (const mate of mates) groups.set(mate.spot, [...(groups.get(mate.spot) ?? []), mate]);
  return mates.map((mate) => {
    const group = groups.get(mate.spot)!,
      i = group.indexOf(mate);
    const spot = spots.find(({ key }) => key === mate.spot) ?? GREEN;
    const isGreen = spot === GREEN,
      isCrowd = group.length > (isGreen ? CROWD_ON_GREEN : CROWD),
      wide = isCrowd ? 8 : isGreen ? 5 : 3,
      apart = isCrowd ? 4.6 : 8.5;
    const row = Math.floor(i / wide),
      inRow = Math.min(wide, group.length - row * wide);
    return {
      ...{ mate, isCrowd },
      x: spot.x + ((i % wide) - (inRow - 1) / 2) * apart,
      y: spot.y + (isGreen ? row * (isCrowd ? 4.5 : 8) : -1 - row * 5),
    };
  });
}

/** Scenery and houses are pictures of the same size, with their feet at a third from the bottom. */
function Toy({
  toy,
  x,
  y,
  size = 1,
  frame = 0,
}: {
  toy: string;
  x: number;
  y: number;
  size?: number;
  frame?: number;
}) {
  return (
    <span
      className="toy"
      style={{ left: `${x}%`, top: `${y}%`, "--size": size, zIndex: Math.round(y) } as object}
    >
      <Sprite toy={toy} frame={frame} />
    </span>
  );
}
function Sprite({ toy, frame }: { toy: string; frame: number }) {
  return (
    <i
      aria-hidden="true"
      style={{ backgroundImage: `url(/toys/${toy}.webp)`, backgroundPositionY: `${(frame * 100) / 3}%` }}
    />
  );
}

const SCENERY: readonly (readonly [string, number, number, number])[] = [
  ["tree0", 25.5, 14, 0.7],
  ["tree2", 51, 13, 0.62],
  ["tree1", 75.5, 15, 0.66],
  ["hedge", 63, 45, 0.7],
  ["tree3", 26, 74, 0.56],
  ["tree0", 74.5, 74, 0.6],
  ["lamp", 26.5, 44, 0.56],
  ["lamp", 74, 44, 0.56],
];

function Ground() {
  return (
    <svg className="ground" viewBox="0 0 1000 780" preserveAspectRatio="none" aria-hidden="true">
      <rect className="earth" x="6" y="30" width="988" height="744" rx="56" />
      <g className="street">
        <path d="M40 262H960M40 520H960" />
        <path d="M252 262V740M748 262V740M500 60V262M500 520V740" />
      </g>
      <rect className="green" x="290" y="300" width="420" height="182" rx="44" />
    </svg>
  );
}

const EVENING = 17 * 60,
  NIGHT = 20 * 60;
const dusk = (minute: number) => Math.min(1, Math.max(0, (minute - EVENING) / (NIGHT - EVENING))) * 0.34;
