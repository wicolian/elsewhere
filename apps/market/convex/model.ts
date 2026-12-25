// A small client for any endpoint that speaks the OpenAI chat completions format.
import { MODEL_TIMEOUT_MS, TOKENS_PER_REPLY } from "./limits";

export type Model = { url: string; key: string; name: string };
export type ToolCall = { id: string; type: "function"; function: { name: string; arguments: string } };
export type Message =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: ToolCall[] }
  | { role: "tool"; tool_call_id: string; content: string };
export type Tool = { type: "function"; function: { name: string; description: string; parameters: object } };
export type Reply = { message: Extract<Message, { role: "assistant" }>; input: number; output: number };

/** A model that did not answer. The message is safe to show. */
export class ModelError extends Error {}

/** Roughly, and on the high side: used to reserve money before a call and when an endpoint reports no usage. */
export const guessTokens = (messages: Message[], tools: Tool[]) =>
  Math.ceil((JSON.stringify(messages).length + JSON.stringify(tools).length) / 3);

export async function chat(model: Model, messages: Message[], tools: Tool[]): Promise<Reply> {
  const body = JSON.stringify({ model: model.name, messages, tools, tool_choice: "auto", max_tokens: TOKENS_PER_REPLY });
  for (let attempt = 0; ; attempt++) {
    const answer = await post(model, body);
    if (answer.ok) return read(await answer.json(), messages, tools);
    const busy = answer.status === 429 || answer.status >= 500;
    if (!busy || attempt === 2) throw new ModelError(`The model answered with an error (${answer.status}).`);
    await new Promise((done) => setTimeout(done, 800 * 2 ** attempt));
  }
}

async function post(model: Model, body: string): Promise<Response> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), MODEL_TIMEOUT_MS);
  try {
    return await fetch(`${model.url.replace(/\/+$/, "")}/chat/completions`, {
      method: "POST", body, signal: stop.signal,
      headers: { "content-type": "application/json", authorization: `Bearer ${model.key}` },
    });
  } catch {
    throw new ModelError(stop.signal.aborted ? "The model took too long to answer." : "The model could not be reached.");
  } finally {
    clearTimeout(timer);
  }
}

type RawReply = {
  choices?: { message?: { content?: string | null; tool_calls?: ToolCall[] } }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number };
};
function read(raw: RawReply, messages: Message[], tools: Tool[]): Reply {
  const said = raw.choices?.[0]?.message;
  if (!said) throw new ModelError("The model sent an answer nobody can read.");
  const calls = said.tool_calls?.filter((call) => call.id && call.function?.name);
  return {
    message: { role: "assistant", content: said.content ?? null, ...(calls?.length ? { tool_calls: calls } : {}) },
    input: raw.usage?.prompt_tokens ?? guessTokens(messages, tools),
    output: raw.usage?.completion_tokens ?? TOKENS_PER_REPLY,
  };
}
