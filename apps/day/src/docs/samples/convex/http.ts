import { httpRouter } from "convex/server";
import { api } from "./_generated/api";
import { httpAction } from "./_generated/server";

const http = httpRouter();

http.route({
  path: "/couriers",
  method: "GET",
  handler: httpAction(async (ctx, request) => {
    const asked = new URL(request.url).searchParams;
    const couriers = await ctx.runQuery(api.shop.couriers, {
      zone: asked.get("zone") ?? "north",
      world: asked.get("world") ?? undefined,
    });
    return Response.json(couriers);
  }),
});

export default http;
