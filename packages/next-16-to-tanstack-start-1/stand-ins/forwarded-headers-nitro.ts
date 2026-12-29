import type { IncomingMessage } from "node:http";
import { definePlugin } from "nitro";
// eslint-disable-next-line @typescript-eslint/ban-ts-comment -- an error only where the tsconfig disallows the extension, so @ts-expect-error can fail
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
