// How big things may get. Nothing but numbers, so the browser can use them too.
/** Planning 24 things takes the rules about 0.4 s, and 40 take 2 s. Convex stops a function after one. */
export const THINGS = 24,
  PEOPLE = 24;
/** Things people ask of every plan. More than this is a plan of their own. */
export const WISHES = 12;
/** People an account keeps between days. */
export const PEOPLE_KEPT = 100;
export const NAME_CHARS = 40,
  TITLE_CHARS = 80,
  NOTE_CHARS = 200,
  LETTER_CHARS = 600,
  /** About twenty seconds of talking. */
  FILM_CHARS = 320,
  /** On the front page anybody can have one made. Six seconds of film cost about 15 cents. */
  ASK_CHARS = 90,
  TEXT_CHARS = 4_000,
  /** One thing said to a planner. */
  TALK_CHARS = 300,
  /** What a planner says back out loud, about twenty seconds. */
  ALOUD_CHARS = 300;
