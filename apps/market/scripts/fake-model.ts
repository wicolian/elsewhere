// A stand-in for a model, on this machine only: speaks the chat completions format, costs nothing and answers from a
// script. It behaves like real ones do on a bad day too: broken JSON, tools that do not exist, a busy signal, and
// attempts to reach a city that is not its own.
//   node scripts/fake-model.ts [port]
import { createServer } from "node:http";
import { pathToFileURL } from "node:url";

type Call = { name: string; arguments: string };
type Body = { messages: { role: string; content: string | null }[]; tools: { function: { name: string } }[] };
const call = (name: string, args: object = {}): Call => ({ name, arguments: JSON.stringify(args) });

/** What it says, turn by turn. Each agent goes through this on its own. */
const script = (target: string): Call[][] => [
  [call("hire_ferry", { ferry: "north", until: 240 }), { name: "set_batch", arguments: "{not json" }],
  [call("set_fee", { isle: "saltgate", coins: 9, world: target }), call("set_fee", { isle: "saltgate", coins: 9, city: "another" }), call("burn_it_down")],
  [call("set_pick_rule", { rule: "nearest" }), call("dream")],
  [call("open_popup", { isle: "kilnhill" }), call("dream")],
  [call("finish")],
];

/** `target` is a world that is not the agent's own, for it to try and reach. */
export function answer(body: Body, target = "") {
  const turn = body.messages.filter(({ role }) => role === "assistant").length;
  const turns = script(target);
  const calls = turns[Math.min(turn, turns.length - 1)]!.map((fn, i) => ({ id: `call_${turn}_${i}`, type: "function", function: fn }));
  return {
    choices: [{ message: { role: "assistant", content: null, tool_calls: calls } }],
    usage: { prompt_tokens: Math.ceil(JSON.stringify(body).length / 4), completion_tokens: 60 },
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const port = Number(process.argv[2] ?? 3412);
  let asked = 0;
  createServer(async (request, response) => {
    if (request.method !== "POST") return void response.writeHead(404).end();
    let text = "";
    for await (const part of request) text += part;
    // Busy now and then, as the real ones are.
    const busy = ++asked % 7 === 0;
    response.writeHead(busy ? 429 : 200, { "content-type": "application/json" });
    response.end(busy ? "{}" : JSON.stringify(answer(JSON.parse(text) as Body)));
  }).listen(port, "127.0.0.1", () => console.log(`A pretend model listens on http://127.0.0.1:${port}/v1`));
}
