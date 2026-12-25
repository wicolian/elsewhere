"use node";

import { request } from "node:http";
import { connect } from "node:net";
import { v } from "convex/values";
import { api } from "./_generated/api";
import { action } from "./elsewhere";

/** The same with what other libraries use. */
export const call = action({
  args: { url: v.string(), way: v.union(v.literal("fetch"), v.literal("http"), v.literal("socket")) },
  handler: async (ctx, { url, way }): Promise<string> => {
    await ctx.runMutation(api.shop.place, { dish: "Before" });
    if (way === "fetch") return await (await fetch(url)).text();
    if (way === "http") return await overHttp(url).catch((cause: unknown) => failed(cause));
    return await overSocket(new URL(url)).catch((cause: unknown) => failed(cause));
  },
});

/** What a library makes of any error. */
const failed = (cause: unknown) => Promise.reject(new Error("Connection error", { cause }));

const overHttp = (url: string) =>
  new Promise<string>((resolve, reject) => {
    request(url, (answer) => answer.setEncoding("utf8").on("data", resolve))
      .on("error", reject)
      .end();
  });

const overSocket = ({ hostname, port }: URL) =>
  new Promise<string>((resolve, reject) => {
    const socket = connect(Number(port), hostname, () => socket.write("GET / HTTP/1.0\r\n\r\n"));
    socket.setEncoding("utf8").on("data", (text) => resolve(String(text).split("\r\n\r\n")[1]!));
    socket.on("error", reject);
  });
