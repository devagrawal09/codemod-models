import type { IncomingMessage } from "node:http";
import { definePlugin } from "nitro";
import { fillForwardedHeaders } from "./forwarded-headers";

export default definePlugin((nitro) => {
  const fetch = nitro.fetch;
  nitro.fetch = (request) => {
    const req = (request as Request & { runtime?: { node?: { req: IncomingMessage } } }).runtime?.node?.req;
    if (req) fillForwardedHeaders(req, request.headers);
    return fetch(request);
  };
});
