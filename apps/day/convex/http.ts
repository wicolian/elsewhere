import { httpRouter } from "convex/server";
import { photon } from "./phone/photon";

const http = httpRouter();
photon.registerRoutes(http);
export default http;
