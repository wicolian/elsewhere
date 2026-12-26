/** Visitors have no name here, only a cap. The server gives everybody in a town a different one. */
const CAPS = [
  ["blue", "#366ce0"],
  ["yellow", "#ffba2e"],
  ["rose", "#c8539c"],
  ["green", "#158370"],
  ["violet", "#9c56c5"],
  ["orange", "#f07f2c"],
  ["red", "#d93a23"],
  ["white", "#fffdf6"],
] as const;
const capOf = (cap: number) => CAPS[cap % CAPS.length]!;

export const inCap = (cap: number) => `the ${capOf(cap)[0]} cap`;
export const someone = (cap: number) => `Someone in ${inCap(cap)}`;

export function Cap({ cap, says }: { cap: number; says?: string }) {
  const [, colour] = capOf(cap);
  return (
    <svg
      className="cap"
      viewBox="0 0 28 20"
      role={says ? "img" : undefined}
      aria-label={says}
      aria-hidden={!says}
    >
      <path
        d="M3.5 13.5C3.5 6.6 7.6 2.5 13 2.5s9 3.8 9.4 9.2c2.2.5 3.6 1.4 3.6 2.7 0 1.9-3.4 2.6-7.5 2.6H6c-1.7 0-2.5-1.2-2.5-3.5Z"
        fill={colour}
        stroke="#20211f"
        strokeOpacity=".75"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <path
        d="M22.4 11.7c-4-1-9.4-.8-13.4.9"
        fill="none"
        stroke="#20211f"
        strokeOpacity=".45"
        strokeWidth="1.2"
      />
    </svg>
  );
}
