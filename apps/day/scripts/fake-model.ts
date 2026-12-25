// A stand-in for a model, on this machine only: speaks the chat completions format, costs nothing and answers from a
// script. It behaves like real ones do on a bad day too: tools that do not exist, broken arguments, a busy signal, and
// attempts to reach a day that is not its own.
//   node scripts/fake-model.ts [port] [milliseconds to think]
import { createServer } from "node:http";
import { pathToFileURL } from "node:url";

type Message = { role: string; content: unknown };
export type Body = { messages: Message[]; tools?: { function: { name: string } }[]; stream?: boolean };
type Call = [name: string, args: object | string];

/** What it says, turn by turn. Each agent goes through this on its own. */
const script = (target: string): Call[][] => [
  [
    ["goOnline", { thing: "pitch" }],
    ["later", { thing: "dentist" }],
    ["burn_it_down", {}],
  ],
  [
    ["later", { thing: "lunch", world: target }],
    ["drop", { thing: "swim", day: "another", visitor: "somebody" }],
    ["drop", "{not json"],
  ],
  [
    ["drop", { thing: "swim" }],
    ["later", { thing: "lunch" }],
    ["atHome", { thing: "dinner" }],
  ],
];

/** `target` is a copy that is not the agent's own, for it to try and reach. */
export function answer({ messages }: Pick<Body, "messages">, target = "") {
  const turn = messages.filter(({ role }) => role === "assistant").length;
  const calls = script(target)[turn];
  return {
    id: `answer-${turn}`,
    object: "chat.completion",
    created: 0,
    model: "pretend",
    choices: [
      {
        index: 0,
        finish_reason: calls ? "tool_calls" : "stop",
        message: {
          role: "assistant",
          content: calls ? null : "The day works now.",
          ...(calls && {
            tool_calls: calls.map(([name, args], i) => ({
              id: `call_${turn}_${i}`,
              type: "function",
              function: { name, arguments: typeof args === "string" ? args : JSON.stringify(args) },
            })),
          }),
        },
      },
    ],
    usage: {
      prompt_tokens: Math.ceil(JSON.stringify(messages).length / 4),
      completion_tokens: 60,
      total_tokens: 0,
    },
  };
}

/** The same answer in the pieces a streaming client expects. */
export function pieces(whole: ReturnType<typeof answer>): string {
  const { message, finish_reason } = whole.choices[0]!;
  const chunk = (delta: object, finish: string | null, more: object = {}) =>
    `data: ${JSON.stringify({ id: whole.id, object: "chat.completion.chunk", created: 0, model: "pretend", choices: [{ index: 0, delta, finish_reason: finish }], ...more })}\n\n`;
  const calls =
    "tool_calls" in message ? message.tool_calls?.map((call, index) => ({ index, ...call })) : undefined;
  return (
    chunk({ role: "assistant", content: message.content, ...(calls && { tool_calls: calls }) }, null) +
    chunk({}, finish_reason, { usage: whole.usage }) +
    "data: [DONE]\n\n"
  );
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const port = Number(process.argv[2] ?? 3412),
    think = Number(process.argv[3] ?? 400);
  let asked = 0;
  createServer(async (request, response) => {
    if (request.method !== "POST") return void response.writeHead(404).end();
    let text = "";
    for await (const part of request) text += part;
    const body = JSON.parse(text) as Body;
    if (process.env.SHOW)
      console.log(
        Object.keys(body).join(" "),
        JSON.stringify((body as { provider?: unknown }).provider ?? null),
      );
    await new Promise((done) => setTimeout(done, think));
    // Busy now and then, as the real ones are.
    if (++asked % 9 === 0)
      return void response
        .writeHead(429, { "content-type": "application/json" })
        .end('{"error":{"message":"busy"}}');
    response.writeHead(200, { "content-type": body.stream ? "text/event-stream" : "application/json" });
    response.end(body.stream ? pieces(answer(body)) : JSON.stringify(answer(body)));
  }).listen(port, "127.0.0.1", () => console.log(`A pretend model listens on http://127.0.0.1:${port}/v1`));
}
