import { TEMPERS } from "day-rules";

const REAL = 268;
/** Where the eight copies run, from the outside in. */
const LANES = TEMPERS.map(({ key }, i) => ({ key, y: 232 - i * 12, from: 176 - i * 7, back: 404 + i * 5 }));
const KEPT = LANES[3]!;

const leave = ({ y, from }: (typeof LANES)[number]) =>
  `M${from - 26} ${REAL}C${from} ${REAL} ${from - 8} ${y} ${from + 26} ${y}`;

/** Who talks to whom. The eight roads are the eight worlds, and one of them comes back. */
export function Together() {
  return (
    <svg className="together" viewBox="0 0 560 480" role="img" aria-labelledby="together-says">
      <title id="together-says">
        The page in your browser is live on Convex. Convex holds your real day and eight worlds that leave it.
        One of them comes back. Next to Convex, Mastra runs the planners that are AI agents, WorkOS signs you
        in, Composio reaches your calendar and your mail, Photon texts your phone, and Hedra makes the toys
        talk. AssemblyAI is connected to your browser and not to Convex.
      </title>
      <rect className="ground" width="560" height="62" />
      <text x="16" y="39">
        Your browser
      </text>
      <text className="does" x="544" y="38" textAnchor="end">
        shows the day, live
      </text>

      <rect className="ground" y="96" width="462" height="206" />
      <text x="16" y="133">
        Convex
      </text>
      <text className="does" x="446" y="132" textAnchor="end">
        eight worlds
      </text>
      {LANES.map((lane) => (
        <path
          key={lane.key}
          className="lane"
          stroke={lane === KEPT ? "var(--ink)" : "var(--field)"}
          d={`${leave(lane)}H${lane === KEPT ? 330 : lane.back - 60}`}
        />
      ))}
      <path className="lane" stroke="var(--ink)" d={`M330 ${KEPT.y}C376 ${KEPT.y} 372 ${REAL} 412 ${REAL}`} />
      <path className="yours" d={`M0 ${REAL}H462`} />
      <text className="does" x="16" y="294">
        your real day
      </text>

      <path
        className="wire"
        d="M44 62V96M44 302V338M220 302V338M380 302V338M140 302V408M298 302V408M514 62V408"
      />
      <text x="0" y="364">
        Mastra
      </text>
      <text className="does" x="0" y="392">
        runs AI planners
      </text>
      <text x="176" y="364">
        WorkOS
      </text>
      <text className="does" x="176" y="392">
        signs you in
      </text>
      <text x="330" y="364">
        Composio
      </text>
      <text className="does" x="330" y="392">
        calendar, mail
      </text>
      <text x="140" y="434" textAnchor="middle">
        Hedra
      </text>
      <text className="does" x="140" y="462" textAnchor="middle">
        makes toys talk
      </text>
      <text x="298" y="434" textAnchor="middle">
        Photon
      </text>
      <text className="does" x="298" y="462" textAnchor="middle">
        texts your phone
      </text>
      <text x="560" y="434" textAnchor="end">
        AssemblyAI
      </text>
      <text className="does" x="560" y="462" textAnchor="end">
        hears you
      </text>
    </svg>
  );
}
