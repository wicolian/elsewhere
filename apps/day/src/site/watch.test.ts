// What leaves the browser when something breaks. The package is the real one, only the network is not.
import { ConvexError } from "convex/values";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

let sent: string[], window: EventTarget;
beforeEach(() => {
  [sent, window] = [[], new EventTarget()];
  vi.resetModules();
  vi.stubGlobal("window", window);
  vi.stubGlobal("document", { readyState: "complete" });
  vi.stubGlobal("location", new URL("https://day.example/r/SECRET1?share=SECRET2"));
  vi.stubGlobal(
    "fetch",
    async (to: unknown, init: RequestInit) => (
      sent.push(`${String(to)} ${String(init.body)}`),
      new Response("{}")
    ),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const breaks = (error: Error) => window.dispatchEvent(Object.assign(new Event("error"), { error }));

test("what broke, on which sort of page and how long eight took is told, and nothing of anybody's day", async () => {
  vi.stubEnv("VITE_SENTRY_DSN", "https://key@o1.ingest.example/7");
  const { watch, asked, ready } = await import("./watch");
  watch();
  asked();
  breaks(new ConvexError("Maria said no already."));
  breaks(
    Object.assign(new TypeError("Maria, +49 151 0000000", { cause: new Error("maria@example.com") }), {
      day: "Dentist",
    }),
  );
  breaks(Object.assign(new Error("x"), { name: "Maria is ill" }));
  ready();
  ready();
  await vi.waitFor(() => expect(sent.join()).toContain("asked for eight to eight ready"), 10_000);
  const all = sent.join("\n");
  expect(all).toContain('"type":"TypeError"');
  expect(all).toContain('"page":"/r"');
  expect(all).not.toMatch(/maria|dentist|\+49|SECRET|day\.example/i);
  expect(all).not.toContain('"infer_ip":"auto"');
  // Two that broke and one that was asked for. The refusal is no failure.
  expect(sent).toHaveLength(3);
});
