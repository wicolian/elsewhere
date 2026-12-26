/**
 * Films come as a whole and not in pieces: Safari plays no film from a server that cannot send it in pieces.
 * Each was made once with Hedra, and is the same for everybody.
 */
const films = new Map<string, Promise<string>>();
export function fetchFilm(path: string): Promise<string> {
  const film =
    films.get(path) ??
    fetch(path)
      .then((got) => (got.ok ? got.blob() : Promise.reject(new Error("no film"))))
      .then((blob) => URL.createObjectURL(blob));
  films.set(path, film);
  film.catch(() => films.delete(path));
  return film;
}

export const isCalm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
