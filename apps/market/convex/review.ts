// A plan in plain sentences. Everything here is read from the world's diff, not from what the agent says it did.
import { clock, COSTS, FERRIES, HOME_BY_ID, ISLES, PLOT_BY_ID } from "market-sim";
import type { FerryId, IsleId } from "market-sim";
import type { Change, Clash } from "convex-elsewhere";
import type { Doc } from "./_generated/dataModel";

export type Sentence = { text: string; kind: "rule" | "hire" | "move" | "kitchen" | "order" };
type Row<T extends "isles" | "dispatch" | "links" | "riders" | "stalls" | "orders"> = Doc<T>;

const isleName = (isle: unknown) => ISLES[isle as IsleId].name;
const many = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
const PICK = { oldest: "the longest waiting order first", nearest: "the shortest trips first", hot: "the freshest dishes first" };
const STATE = { cooking: "still cooking", ready: "ready to pick up", onway: "already on its way", done: "delivered", lost: "cancelled" };

const RULES: Record<string, (value: never, was: never, isle: string) => string> = {
  fee: (coins: number, was: number, isle) => `Charge ${many(coins, "coin")} for delivery to ${isle} instead of ${was}`,
  promise: (minutes: number, was: number, isle) => `Promise ${isle} dinner in ${minutes} minutes instead of ${was}`,
  pausedUntil: (until: number, _was, isle) => `Take no new orders from ${isle} until ${clock(until)}`,
  patience: (minutes: number, _was, isle) => `Ask ${isle} to be patient for ${minutes} more minutes`,
  batch: (size: number, was: number) => `Let riders carry up to ${many(size, "order")} at a time instead of ${was}`,
  pick: (rule: keyof typeof PICK) => `Send riders for ${PICK[rule]}`,
};

const groups = <T>(rows: T[], by: (row: T) => string): T[][] =>
  Object.values(Object.groupBy(rows, by)).filter((group): group is T[] => !!group);

export function sentences(changes: Change[]): Sentence[] {
  const docs = <T extends Parameters<typeof rowsOf>[1]>(table: T, op: Change["op"], field?: string) => rowsOf(changes, table, op, field) as Row<T>[];
  const said: Sentence[] = [];

  for (const link of docs("links", "changed", "hiredUntil"))
    said.push({ kind: "hire", text: `Hire the ${FERRIES[link.key as FerryId].name} until ${clock(link.hiredUntil!)}, ${COSTS.ferry[link.key as FerryId] * 30} coins a half hour` });
  for (const crew of groups(docs("riders", "added"), (rider) => String(rider.shiftEnds)))
    said.push({ kind: "hire", text: `Call in ${many(crew.length, "extra rider")} until ${clock(crew[0]!.shiftEnds)}, ${COSTS.hiredRider * 30} coins a half hour each` });
  for (const stall of docs("stalls", "added"))
    said.push({ kind: "kitchen", text: `Open ${stall.name} on ${isleName(PLOT_BY_ID.get(stall.plot)!.isle)}, a pop-up kitchen for that isle, ${COSTS.popup * 30} coins a half hour` });
  // A rider who was called in by this plan may be moved by it too, so look at both.
  const moved = [...docs("riders", "changed", "base"), ...docs("riders", "added").filter((rider) => rider.base !== "slipway")];
  for (const crew of groups(moved, (rider) => rider.base))
    said.push({ kind: "move", text: crew[0]!.base === "slipway" ? `Let ${many(crew.length, "rider")} roam the whole market again` : `Keep ${many(crew.length, "rider")} on ${isleName(crew[0]!.base)}` });
  for (const { table, op, fields, doc } of changes) if (op === "changed" && (table === "isles" || table === "dispatch"))
    for (const [field, { from, to }] of Object.entries(fields)) {
      const say = RULES[field];
      if (say) said.push({ kind: "rule", text: say(to as never, from as never, table === "isles" ? isleName((doc as Row<"isles">).isle) : "") });
    }
  for (const gone of groups(docs("orders", "changed", "state"), (order) => HOME_BY_ID.get(order.home)!.isle))
    said.push({ kind: "order", text: `Cancel and refund ${many(gone.length, "order")} on ${isleName(HOME_BY_ID.get(gone[0]!.home)!.isle)}` });
  return said;
}
const rowsOf = (changes: Change[], table: "links" | "riders" | "stalls" | "orders", op: Change["op"], field?: string): unknown[] =>
  changes.filter((one) => one.table === table && one.op === op && (!field || field in one.fields)).map((one) => one.doc);

const VALUE: Record<string, (value: never) => string> = {
  fee: (n: number) => many(n, "coin"), promise: (n: number) => `${n} minutes`, patience: (n: number) => `${n} minutes`,
  pausedUntil: (n: number) => (n ? `until ${clock(n)}` : "not paused"), hiredUntil: (n: number | null) => (n ? `until ${clock(n)}` : "not hired"),
  open: (yes: boolean) => (yes ? "open" : "closed"), batch: (n: number) => many(n, "order"), pick: (rule: keyof typeof PICK) => PICK[rule],
  base: (isle: IsleId) => isleName(isle), state: (state: keyof typeof STATE) => STATE[state],
};
const FIELD: Record<string, string> = {
  fee: "The delivery fee", promise: "The promised time", patience: "The patience asked for", pausedUntil: "The pause",
  hiredUntil: "The hire", open: "Whether it is open", batch: "How many orders a rider carries", pick: "Who gets fed first",
};

/** A clash as a person would tell it. `about` is the row it is about, when it still exists. */
export function tellClash({ key, table, field, reality, world, why }: Clash, about: unknown) {
  const show = (value: unknown) => (why !== "both-changed" ? null : VALUE[field ?? ""]?.(value as never)) ?? null;
  const said = { key, reality: show(reality) ?? (why === "removed-in-reality" ? "gone" : "changed"), world: show(world) ?? (why === "removed-in-world" ? "removed" : "changed") };
  if (table === "orders" && about) {
    const { customer, dish, home } = about as Row<"orders">;
    return { ...said, sentence: `The plan cancels ${customer}'s ${dish.toLowerCase()} for ${isleName(HOME_BY_ID.get(home)!.isle)}, but it has moved on since` };
  }
  if (table === "riders" && about) return { ...said, sentence: `${(about as Row<"riders">).name} was moved to two places` };
  const where = !about ? "" : table === "isles" ? ` for ${isleName((about as Row<"isles">).isle)}` : table === "links" ? ` of the ${FERRIES[(about as Row<"links">).key as FerryId]?.name ?? "bridge"}` : "";
  return { ...said, sentence: `${FIELD[field ?? ""] ?? "A row"}${where} changed in the plan and in the real city` };
}

/** Some clashes have one sensible answer. A dinner still in the kitchen can be cancelled, one already eaten cannot. */
export function quietAnswer({ table, reality, field, why }: Clash): "reality" | "world" | null {
  if (table !== "orders") return null;
  if (why === "removed-in-reality" || reality === "done" || reality === "lost") return "reality";
  if (field === "rider") return "world";
  return field === "state" && (reality === "cooking" || reality === "ready") ? "world" : null;
}
