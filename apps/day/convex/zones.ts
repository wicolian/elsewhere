// Between a moment and what the clock on the wall says somewhere. The minutes of a day are minutes on that clock, also on
// the day the clocks change: 3 pm is 900, however long the night was.
const MINUTE = 60_000,
  HOUR = 60 * MINUTE,
  DAY = 24 * HOUR;

const clocks = new Map<string, Intl.DateTimeFormat>();
function clockIn(zone: string): Intl.DateTimeFormat {
  let clock = clocks.get(zone);
  if (!clock) {
    clock = new Intl.DateTimeFormat("en-US", {
      timeZone: zone,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
    });
    clocks.set(zone, clock);
  }
  return clock;
}

export function isZone(zone: string): boolean {
  try {
    return !!clockIn(zone);
  } catch {
    return false;
  }
}

/** The clock on the wall, written down as if it were UTC. */
function wall(at: number, zone: string): number {
  const part = Object.fromEntries(
    clockIn(zone)
      .formatToParts(at)
      .map(({ type, value }) => [type, Number(value)]),
  );
  return Date.UTC(part.year!, part.month! - 1, part.day!, part.hour!, part.minute!, part.second!);
}

/** The moment a clock on the wall shows this. A time that happens twice is the first one, one that is left out moves on. */
function moment(shown: number, zone: string): number {
  const [before, after] = [shown - DAY, shown + DAY].map((at) => shown - (wall(at, zone) - at));
  return wall(before!, zone) !== shown && wall(after!, zone) === shown ? after! : before!;
}

/** One date in one time zone. */
export class LocalDay {
  /** Midnight on the wall. */
  readonly #date: number;
  readonly zone: string;

  /** `midnight` may be an hour off, as it is for everybody who counts back from noon on the day the clocks change. */
  constructor(midnight: number, zone: string) {
    this.zone = zone;
    this.#date = Math.floor(wall(midnight + 12 * HOUR, zone) / DAY) * DAY;
  }
  /** Where a day has to begin for its minutes to be right from the early morning on, whatever the clocks did in the night. */
  get midnight(): number {
    return this.at(720) - 12 * HOUR;
  }
  at(minute: number): number {
    return moment(this.#date + minute * MINUTE, this.zone);
  }
  minute(at: number): number {
    return Math.floor((wall(at, this.zone) - this.#date) / MINUTE);
  }
}
