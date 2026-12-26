import { draw, ease, type Drawing } from "./draw";
import { clamp, moveLand, type Land, type Model } from "./layout";
import type { Frame } from "./Canvas";

export type Entry = Pick<Drawing, "drag" | "model"> & {
  id: string;
  node: HTMLElement;
  view: "day" | "row" | "plan" | "messages" | "kept" | "phone";
  minute?: number;
  visitor?: number;
  order?: number;
  /** the street it is a copy of, and where it begins */
  from?: string;
};
type Motion = {
  target: Entry;
  from: Land;
  at: Land;
  start: number;
  previous?: Model;
  exit?: boolean;
  walkStart?: number;
  flood?: number;
  rebound?: Drawing["drag"];
};

function position({ node, model }: Entry): Land {
  const r = node.getBoundingClientRect();
  return { ...model.land, x: model.land.x + r.left, y: model.land.y + r.top };
}

/** Keep the last painted positions when React replaces rows with one open day. */
export class Scene {
  slots = new Map<string, Entry>();
  private motion = new Map<string, Motion>();
  private last?: Motion;
  private pin?: DOMRect;
  private admit(slot: Entry, time: number) {
    const saved = this.motion.get(slot.id);
    if (saved?.target === slot && !saved.exit) return saved;
    const old = saved ?? (slot.from ? this.motion.get(slot.from) : undefined) ?? this.last;
    const changed = old?.target.view !== slot.view;
    const before = old?.target;
    const visit = slot.visitor !== undefined && before?.visitor !== slot.visitor;
    const drop = before?.drag && !slot.drag;
    const move = changed || old?.exit || drop || before?.model.day !== slot.model.day;
    const opening = slot.view === "kept" && before?.view === "messages";
    const here = position(slot);
    // When our pick lands above the rows they all make room at once. A street that slid there would cross the pick.
    const jumps =
      slot.order !== undefined && before?.view === "row" && Math.abs(here.y - old!.at.y) > 3 * here.u;
    const was = (!jumps && old?.at) || here;
    const next: Motion = {
      target: slot,
      at: was,
      start: move ? time + (slot.order ?? 0) * (changed ? 24 : 0) : old.start,
      from: move ? was : old.from,
      previous: move ? before?.model : old.previous,
      rebound: drop ? before?.drag : move ? undefined : old.rebound,
      walkStart: visit ? time : old?.walkStart,
      flood: opening ? time : slot.view === "kept" ? old?.flood : undefined,
    };
    this.motion.set(slot.id, next);
    return next;
  }

  paint({ brush, height, time, calm }: Frame) {
    let active = false;
    const slots = Array.from(this.slots.values());
    this.pin = document.querySelector(".real-day canvas")?.getBoundingClientRect() ?? this.pin;
    const present = slots.map((slot) => this.admit(slot, time));
    const focus = present[0];
    for (const [id, old] of this.motion) {
      if (this.slots.has(id)) continue;
      if (!old.exit) {
        old.exit = true;
        old.start = time;
        old.from = old.at;
      }
      const t = calm ? 1 : ease((time - old.start) / 360);
      if (t === 1 || !focus || old.target.view !== "row" || focus.target.view !== "plan") {
        this.motion.delete(id);
        continue;
      }
      active = true;
      const y = old.from.y + (old.from.y < focus.from.y ? -1 : 1) * height * t;
      draw(brush, {
        model: old.target.model,
        land: { ...old.from, y },
        progress: 1,
        clock: 720,
        breakage: 0,
        flood: 1,
        onWalk: false,
      });
    }
    for (const item of present) {
      const { target, previous, from, start, walkStart, flood } = item;
      const { model, drag, minute, visitor } = target;
      const t = calm ? 1 : ease((time - start) / 474);
      const end = position(target);
      const since = calm || flood === undefined ? Infinity : time - flood;
      const paint = clamp((since - 670) / 1540, 0, 1);
      const welcome =
        visitor === undefined || walkStart === undefined
          ? undefined
          : calm
            ? 1
            : ease((time - walkStart) / 1250);
      const pin = this.pin;
      if (since < 740 && pin) {
        const dock = {
          x: pin.left + pin.width / 2,
          y: pin.top + pin.height * 0.58,
          u: pin.height * 0.26,
          w: pin.width * 0.955,
          angle: 0,
        };
        item.at =
          since < 295
            ? moveLand(from, dock, ease(since / 295))
            : moveLand(dock, end, ease((since - 295) / 445));
      } else item.at = moveLand(from, end, t);
      const reach = item.at.angle ? item.at.w / 2 + 60 : item.at.u * 3;
      if (item.at.y + reach < 0 || item.at.y - reach > height) {
        // A row just outside the viewport can still be travelling into it.
        active ||= t < 1 && end.y + reach > 0 && end.y - reach < height;
        continue;
      }
      const falling = previous?.damage.length ? 1 : t;
      draw(brush, {
        model,
        land: item.at,
        prior: previous,
        progress: t,
        breakage: falling,
        flood: paint,
        clock: minute ?? 720,
        onWalk: minute !== undefined,
        drag,
        rebound: t < 1 ? item.rebound : undefined,
        welcome,
        actor: visitor,
      });
      active ||= t < 1 || paint < 1 || (welcome !== undefined && welcome < 1);
    }
    if (present.length === 1) this.last = focus;
    return active;
  }
}
