import { place, type Land } from "./layout";
import { ellipse } from "./ground";
import { toy } from "./toys";
import { ease, type Brush, type Piece } from "./draw";
export function light(
  c: Brush,
  l: Land,
  pieces: Piece[],
  flood: number,
  night: number,
  clock: number,
  onWalk: boolean,
  welcome?: number,
) {
  const { u, w } = l;
  if (flood > 0 && flood < 1) {
    const front = place(l, w * flood);
    const g = c.createLinearGradient(
      front.x - 1.3 * u * Math.cos(l.angle),
      front.y - 1.3 * u * Math.sin(l.angle),
      front.x + 1.3 * u * Math.cos(l.angle),
      front.y + 1.3 * u * Math.sin(l.angle),
    );
    g.addColorStop(0, "rgba(255,225,156,0)");
    g.addColorStop(0.49, "rgba(255,239,174,.44)");
    g.addColorStop(1, "rgba(255,255,250,0)");
    c.save();
    c.globalCompositeOperation = "source-atop";
    c.fillStyle = g;
    c.fillRect(0, 0, c.canvas.width, c.canvas.height);
    c.restore();
  }
  if (onWalk && clock < 735) {
    c.save();
    c.globalCompositeOperation = "source-atop";
    c.fillStyle = "rgba(255,178,94," + 0.185 * ease((735 - clock) / 255) + ")";
    c.fillRect(0, 0, c.canvas.width, c.canvas.height);
    c.restore();
  }
  if (welcome !== undefined && welcome > 0.5) {
    const at = pieces.find((p) => p.name === "home");
    if (at) {
      const img = toy("home");
      if (!img) return;
      const a = img.width;
      c.save();
      c.shadowColor = "#ffb740";
      c.shadowBlur = at.s * 0.25;
      c.globalAlpha = (welcome - 0.5) * 2;
      c.drawImage(img, 0, 3 * a, a, a, at.x - 1.5 * at.s, at.y - 2 * at.s, 3 * at.s, 3 * at.s);
      c.restore();
    }
  }
  if (night > 0) {
    c.save();
    c.globalCompositeOperation = "source-atop";
    c.fillStyle = "rgba(30,44,94," + 0.55 * night + ")";
    c.fillRect(0, 0, c.canvas.width, c.canvas.height);
    c.restore();
    c.save();
    c.globalAlpha = night;
    for (const { x, y, s, name } of pieces) {
      const img = toy(name);
      if (!img) continue;
      if (
        img.height !== 4 * img.width ||
        ![
          "home",
          "lamp",
          "office",
          "school",
          "clinic",
          "party",
          "cafe",
          "food",
          "airport",
          "shop",
          "salon",
          "station",
          "hotel",
          "garage",
          "gym",
        ].includes(name)
      )
        continue;
      const a = img.width;
      c.shadowColor = "#ffc260";
      c.shadowBlur = s * 0.139;
      c.drawImage(img, 0, a * 3, a, a, x - s * 1.5, y - s * 2, s * 3, s * 3);
      if (name === "lamp") {
        const ly = y - s * 0.84;
        const glow = c.createRadialGradient(x, ly, 0, x, ly, s * 0.609);
        glow.addColorStop(0, "rgba(255,226,131,.68)");
        glow.addColorStop(1, "rgba(255,183,85,0)");
        ellipse(c, x, ly, 0.61 * s, 0.61 * s, glow);
      }
    }
    c.restore();
  }
}
