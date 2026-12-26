"use node";
// What a planner does, for Sentry's agent tracing: every call of a model and every lever, as a piece of its own.
//
// Mastra tells what happens inside an agent, and this passes it on. Not with Mastra's own exporter for Sentry: that makes
// one span of all the calls a planner makes, so nobody can see which of them was slow.
import { SpanType, TracingEventType } from "@mastra/core/observability";
import type { ExportedSpan, ObservabilityExporter, TracingEvent } from "@mastra/core/observability";
import type { Facts, Piece } from "../trace";

/** For `new Mastra`, so that what happens inside an agent ends up in this piece. */
export async function observed(its: Piece, facts: Facts): Promise<object> {
  if (!its.isOn) return {};
  const { Observability } = await import("@mastra/observability");
  return {
    observability: new Observability({
      configs: { sentry: { serviceName: "day", exporters: [new ToSentry(its, facts)] } },
    }),
  };
}

/** Calls of a model and levers have nothing below them, so each is told once, when it is over. */
class ToSentry implements ObservabilityExporter {
  readonly name = "to-sentry";
  constructor(
    private readonly its: Piece,
    /** What is true of everything this agent does. */
    private readonly facts: Facts,
  ) {}

  async exportTracingEvent({ type, exportedSpan: one }: TracingEvent) {
    if (type !== TracingEventType.SPAN_ENDED) return;
    const told =
      one.type === SpanType.MODEL_INFERENCE
        ? call(one as ExportedSpan<SpanType.MODEL_INFERENCE>)
        : one.type === SpanType.TOOL_CALL
          ? lever(one as ExportedSpan<SpanType.TOOL_CALL>)
          : null;
    if (!told) return;
    const { name, op, facts, words } = told;
    this.its.told({
      ...{ name, op, from: one.startTime, to: one.endTime ?? new Date() },
      facts: { ...this.facts, ...facts, ...(this.its.withWords ? words : {}) },
      // The kind of error and nothing else: the message may quote the day.
      problem: one.errorInfo && (one.errorInfo.name ?? "Error"),
    });
  }
  async flush() {}
  async shutdown() {}
}

type Told = { name: string; op: string; facts: Facts; words: Facts };
function call({ attributes = {}, input, output }: ExportedSpan<SpanType.MODEL_INFERENCE>): Told {
  const { model = "unknown", provider, usage, finishReason, stepIndex, responseModel } = attributes;
  return {
    name: `chat ${model}`,
    op: "gen_ai.chat",
    facts: {
      "gen_ai.operation.name": "chat",
      "gen_ai.request.model": model,
      "gen_ai.response.model": responseModel ?? model,
      "gen_ai.provider.name": provider,
      "gen_ai.usage.input_tokens": usage?.inputTokens,
      "gen_ai.usage.output_tokens": usage?.outputTokens,
      "gen_ai.usage.cache_read.input_tokens": usage?.inputDetails?.cacheRead,
      "gen_ai.usage.reasoning.output_tokens": usage?.outputDetails?.reasoning,
      "gen_ai.response.finish_reasons": finishReason && JSON.stringify([finishReason]),
      "planner.turn": (stepIndex ?? 0) + 1,
    },
    words: { "gen_ai.input.messages": heard(input), "gen_ai.output.messages": said(output) },
  };
}

function lever({ entityName, name, attributes, input, output }: ExportedSpan<SpanType.TOOL_CALL>): Told {
  const tool = entityName ?? name;
  return {
    name: `execute_tool ${tool}`,
    op: "gen_ai.execute_tool",
    facts: {
      "gen_ai.operation.name": "execute_tool",
      "gen_ai.tool.name": tool,
      "gen_ai.tool.call.id": attributes?.toolCallId,
      "gen_ai.tool.type": "function",
    },
    words: { "gen_ai.tool.call.arguments": asText(input), "gen_ai.tool.call.result": asText(output) },
  };
}

const asText = (what: unknown) =>
  what === undefined ? undefined : typeof what === "string" ? what : JSON.stringify(what);
const text = (what: unknown) => ({ type: "text", content: asText(what) });

/** What the model read, in the shape in which Sentry shows a conversation. */
function heard(input: unknown) {
  const all = Array.isArray(input) ? input : (input as { messages?: unknown[] } | undefined)?.messages;
  return JSON.stringify(
    (all ?? [input]).map((one: { role?: string; content?: unknown }) => ({
      role: one?.role ?? "user",
      parts: [text(one?.content ?? one)],
    })),
  );
}
function said(output: unknown) {
  const { text: words, toolCalls = [] } = (output ?? {}) as {
    text?: string;
    toolCalls?: { toolCallId: string; toolName: string; args: unknown }[];
  };
  const calls = toolCalls.map(({ toolCallId: id, toolName: name, args }) => ({
    ...{ type: "tool_call", id, name, arguments: args },
  }));
  return JSON.stringify([{ role: "assistant", parts: [...(words ? [text(words)] : []), ...calls] }]);
}
