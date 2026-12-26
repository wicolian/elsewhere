import { httpRouter } from "convex/server";
import { api } from "./_generated/api";
import { httpAction } from "./elsewhere";

const http = httpRouter();

http.route({
  path: "/couriers",
  method: "GET",
  // /couriers?zone=north answers from reality, and /couriers?zone=north&world=... from that world.
  handler: httpAction(async (ctx, request) => {
    const zone = new URL(request.url).searchParams.get("zone") ?? "north";
    return Response.json(await ctx.runQuery(api.shop.couriers, { zone }));
  }),
});

export default http;
