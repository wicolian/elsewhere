import { httpRouter } from "convex/server";
import { photon } from "./phone/photon";
import { door } from "./shop/guest";

const http = httpRouter();
photon.registerRoutes(http);
door.addRoutes(http);
export default http;
