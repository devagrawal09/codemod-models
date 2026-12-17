// Written by the Next.js to TanStack Start codemod: next.config's redirects, rewrites and headers,
// then proxy.ts, run in front of TanStack Start, as they did in front of Next.js.
import { createServerEntry } from "@tanstack/react-start/server-entry";
import { createStartHandler } from "@tanstack/react-start/server";

import { pipeline } from "./start/proxy-pipeline";
import { streamWithNavigation } from "./start/html-navigation";
// Start's RSC build lists the server functions it may run before it builds client components, from the
// modules the server reaches. Server actions only client components import would be missing from that
// list, and calling one would fail with "Server function info not found".
import "../app/actions";
import { runNextPipeline, isPublicContinuation } from "./start/next/request";
const fetch = createStartHandler(streamWithNavigation);
export default createServerEntry({
  fetch(request, opts) {
    if (isPublicContinuation(request)) return fetch(request, opts);
    return runNextPipeline(request, pipeline, (next) => fetch(next, opts));
  },
});
