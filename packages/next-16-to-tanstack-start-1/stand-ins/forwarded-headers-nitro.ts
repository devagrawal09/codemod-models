import type { IncomingMessage } from "node:http";
import { definePlugin } from "nitro";
// @ts-ignore Native Node needs the extension even when the app's tsconfig disallows it.
import { fillForwardedHeaders } from "./forwarded-headers.ts";

export default definePlugin((nitro) => {
  const fetch = nitro.fetch;
  nitro.fetch = (request) => {
    const req = (request as Request & { runtime?: { node?: { req: IncomingMessage } } }).runtime?.node?.req;
    if (req) fillForwardedHeaders(req, request.headers);
    return fetch(request);
  };
});
