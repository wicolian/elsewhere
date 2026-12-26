import { httpRouter } from "convex/server";
import { api } from "./_generated/api";
import { door } from "./door";
import { httpAction } from "./elsewhere";

const http = httpRouter();

http.route({
  path: "/orders",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    await ctx.runMutation(api.shop.place, { dish: await request.text() });
    const orders = await ctx.runQuery(api.shop.orders, {});
    return Response.json(orders.map(({ dish }) => dish));
  }),
});

door.addRoutes(http);

export default http;
