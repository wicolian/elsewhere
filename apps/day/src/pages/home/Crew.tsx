import { TEMPERS, type TemperKey } from "day-rules";
import { useState } from "react";
import { CREED, OnFilm } from "../day/Crew";

/** The eight planners. Only after a tap one of them speaks, and only then its film is fetched. */
export function Crew() {
  const [who, talk] = useState<TemperKey | null>(null);
  return (
    <div className="crew">
      {TEMPERS.map(({ key, name }) => (
        <button
          key={key}
          type="button"
          aria-label={who === key ? "Stop" : `Hear ${name}`}
          onClick={() => talk(who === key ? null : key)}
        >
          <span className="frame">
            {who === key ? (
              <>
                <OnFilm of={key} does="creed" ended={() => talk(null)} />
                <q role="status">{CREED[key]}</q>
              </>
            ) : (
              <img src={`/crew/${key}.webp`} alt="" width="480" height="480" loading="lazy" />
            )}
          </span>
          {name}
        </button>
      ))}
    </div>
  );
}
