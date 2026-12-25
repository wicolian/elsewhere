// The whole story on a real local Convex, with a stopwatch: a city, a storm, a question, eight plans, a clash, a merge,
// and then what really happened next to what was predicted.
//   node scripts/story.ts [--question "..."] [--after 40]
import { parseArgs } from "node:util";
import { anyApi } from "convex/server";
import { ConvexHttpClient } from "convex/browser";
import { ISLES, onTimePct } from "market-sim";
import type { IsleId } from "market-sim";
import { api } from "../convex/_generated/api.js";
import { adminKey, client, meter, until, URL, wait } from "./live.ts";
import type { Usage } from "./live.ts";

const { values } = parseArgs({ options: {
  question: { type: "string", default: "How do we keep Kilnhill fed tonight?" },
  after: { type: "string", default: "40" }, // seconds of reality to watch after the merge
} });
const visitor = crypto.randomUUID();
const began = performance.now();
let last = began;
const say = (what: string) => {
  const now = performance.now();
  console.log(`${((now - began) / 1000).toFixed(1).padStart(6)} s  +${((now - last) / 1000).toFixed(2).padStart(5)}  ${what}`);
  last = now;
};
const inside = new ConvexHttpClient(URL) as ConvexHttpClient & { setAdminAuth(key: string): void; function(ref: unknown, component: undefined, args: object): Promise<unknown> };
inside.setAdminAuth(adminKey());
const usage = meter();
const bytes = new Map<string, Map<string, Usage>>();
const chapter = async (name: string) => { await wait(1_200); bytes.set(name, usage.take()); last = performance.now(); };

const city = await client.mutation(api.cities.start, { visitor });
await client.mutation(api.cities.here, { city, visitor });
const heart = setInterval(() => void client.mutation(api.cities.here, { city, visitor }), 20_000);
let live = await until(api.cities.view, { city }, (view) => view.awake && view.minute > 0);
say(`a city is awake: ${live.riders.length} riders, ${live.stalls.length} stalls`);
// Somebody is looking at the map the whole time, as in the app.
client.onUpdate(api.cities.view, { city }, (view) => { live = view; });

await inside.function(anyApi.cities!.skipTo, undefined, { city, minute: 120 });
say("skipped to 8:00 pm, simulated in one go");
await client.mutation(api.storms.breakBridge, { city, visitor });
await until(api.cities.view, { city }, (view) => view.storm !== null && view.minute >= 126);
say(`the storm broke the Long Bridge, ${live.stats.waiting} orders are waiting`);
await chapter("start and storm");

const ask = await client.mutation(api.ask.start, { city, visitor, question: values.question });
say(`asked: ${values.question}`);
const ready = await until(api.ask.view, { ask }, ({ state }) => state === "ready", 240_000);
say(`${ready.agents.length} agents are done after ${ready.dreams} evenings (${ready.mode})`);
console.log(`          ${ready.note}`);
const none = ready.baseline!;
console.log(`          nobody does anything: ${onTimePct(none)}% on time, ${none.cash} coins, ${none.angry} angry, ${none.lost} lost`);
for (const agent of ready.agents.toSorted((a, b) => (a.rank ?? 99) - (b.rank ?? 99)))
  console.log(`      ${agent.rank ?? "-"}. ${agent.name.padEnd(10)}${agent.best ? `${agent.best.onTimePct}% on time, ${agent.best.cash} coins, ${agent.best.angry} angry` : agent.doing} | ${agent.plan.join("; ")}`);

const winner = ready.agents.find(({ rank }) => rank === 1) ?? (() => { throw new Error("No agent came back with a plan"); })();
last = performance.now();
const { trace } = await client.query(api.ask.trace, { trace: winner.trace! });
say(`replay of ${winner.name}'s evening: ${trace.legs.length} walks, ${trace.marks.length} marks`);
const plan = await client.query(api.ask.review, { world: winner.world });
say(`review: ${plan.zeroCopied.rowsInCity} rows in the city, ${plan.zeroCopied.rowsCopied} copied, ${plan.zeroCopied.rowsChanged} changed`);
for (const { text } of plan.sentences) console.log(`          ${text}`);
for (const { label } of plan.held) console.log(`          held back: ${label}`);
await chapter("ask");

// Reality moves: the owner changes the very thing this plan also wants to change, to something else.
const ISLE = Object.fromEntries(Object.entries(ISLES).map(([id, { name }]) => [name, id as IsleId]));
const owner = { city, visitor };
const heard = (pattern: RegExp) => plan.sentences.map(({ text }) => pattern.exec(text)).find((found) => found !== null);
const promised = heard(/^Promise (.+) dinner in (\d+)/), charged = heard(/^Charge (\d+) .* to (.+) instead/), carried = heard(/^Let riders carry up to (\d+)/);
if (promised) await client.mutation(api.levers.setPromise, { ...owner, isle: ISLE[promised[1]!]!, minutes: Number(promised[2]) - 5 });
else if (charged) await client.mutation(api.levers.setFee, { ...owner, isle: ISLE[charged[2]!]!, coins: Number(charged[1]) + 1 });
else if (carried) await client.mutation(api.levers.setBatch, { ...owner, size: carried[1] === "2" ? 3 : 2 });
else if (heard(/^Send riders for/)) await client.mutation(api.levers.setPickRule, { ...owner, rule: heard(/the longest waiting/) ? "nearest" : "hot" });
else console.log("          this plan changes no rule, so the owner has nothing to clash with");
const torn = await until(api.ask.review, { world: winner.world }, ({ clashes }) => clashes.length > 0, 10_000).catch(() => plan);
say(`the owner changed something in the real city, the open review shows ${torn.clashes.length} clash`);
for (const { sentence, reality, world } of torn.clashes) console.log(`          ${sentence}: ${reality} in the city, ${world} in the plan`);
const refused = await client.mutation(api.ask.keep, { world: winner.world, visitor });
say(refused.ok ? "kept, there was nothing to settle" : "keeping it without settling is refused, nothing changed");
if (!refused.ok) {
  const kept = await client.mutation(api.ask.keep, { world: winner.world, visitor, settle: Object.fromEntries(refused.clashes.map(({ key }) => [key, "world" as const])) });
  if (!kept.ok) throw new Error("Still clashing after settling everything");
  say(`settled for the plan and kept: ${kept.added} rows added, ${kept.changed} changed, ${kept.sent} held messages sent`);
}
await chapter("review and keep");

const reality = Number(values.after);
await wait(reality * 1000);
const track = (await client.query(api.ask.track, { ask }))!;
say(`watched reality for ${reality} s`);
for (const real of track.actual) {
  const dreamt = track.predicted.find(({ minute }) => minute === real.minute);
  if (dreamt) console.log(`          minute ${real.minute}: predicted ${onTimePct(dreamt)}% on time and ${dreamt.cash} coins, really ${onTimePct(real)}% and ${real.cash}`);
}
if (live.messages.length) console.log(`          ${live.messages.length} messages went out, the newest to ${live.messages[0]!.to}`);
await chapter(`${reality} s of reality`);

clearInterval(heart);
await usage.stop();
await client.close();

const kb = (n: number) => `${(n / 1024).toFixed(0)} KB`.padStart(9);
let all = 0;
for (const [name, calls] of bytes) {
  const sum = [...calls.values()].reduce((s, one) => ({ calls: s.calls + one.calls, bytes: s.bytes + one.read + one.written }), { calls: 0, bytes: 0 });
  all += sum.bytes;
  console.log(`\n${name}: ${kb(sum.bytes).trim()} in ${sum.calls} calls`);
  for (const [fn, one] of [...calls].sort(([, a], [, b]) => b.read + b.written - a.read - a.written).slice(0, 7))
    console.log(`  ${fn.padEnd(34)}${String(one.calls).padStart(5)} calls ${kb(one.read)} read ${kb(one.written)} written, slowest ${one.slowest.toFixed(0)} ms${one.retries ? `, ${one.retries} retries` : ""}${one.errors ? `, ${one.errors} errors` : ""}`);
}
console.log(`\nDatabase traffic for this session: ${(all / 1024 / 1024).toFixed(2)} MB`);
process.exit(0);
