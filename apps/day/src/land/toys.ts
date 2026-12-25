const images = new Map<string, HTMLImageElement>();
export let generation = 0;
const redraw = new Set<() => void>();

/** Each canvas paints immediately, then fills in just the buildings it asked for. */
export function toy(name: string) {
  let image = images.get(name);
  if (!image) {
    image = new Image();
    images.set(name, image);
    image.onload = () => {
      generation++;
      redraw.forEach((draw) => draw());
    };
    image.onerror = () => {
      image!.onerror = null;
      if (name !== "unknown") image!.src = "/toys/unknown.webp";
    };
    image.src = "/toys/" + name + ".webp";
  }
  return image.complete && image.naturalWidth ? image : undefined;
}
export function onPaint(draw: () => void) {
  redraw.add(draw);
  return () => {
    redraw.delete(draw);
  };
}
