import { serve } from "srvx/node";
import { staticMiddleware } from "srvx/static";
import handler from "../dist/server/server.js";

serve({
  port: Number(process.env.PORT ?? 8080),
  hostname: "0.0.0.0",
  middleware: [staticMiddleware({ dir: "./dist/client" })],
  fetch: (request) => handler.fetch(request),
});
