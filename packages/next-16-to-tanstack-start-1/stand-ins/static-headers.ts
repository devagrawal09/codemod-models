// next.config's headers() on the public files and build assets Nitro's static handler answers, as Next.js applies
// them to every response. Written by the Next.js to TanStack Start codemod; installed for every app (static-proxy.ts
// calls installStaticHeaders too). Headers only, decided by who answered: the static handler Nitro registered (the
// function itself, found by identity in the server's middleware) is wrapped in place, and its own successful answer
// for a file gets the rules. Whatever answers before it (a route rule, a request hook), after it, or instead of it
// when it fails (an error handler) is untouched. With no headers() rules nothing is wrapped.
import { definePlugin } from "nitro";
import type * as RequestPipeline from "./next/request.ts";
// @ts-ignore Native Node needs the extension even when the app's tsconfig disallows it.
import * as staticHandlers from "./static-handler.ts";

const { installStaticHeaders } = staticHandlers;
type Rules = RequestPipeline.HeaderRules;

export default (
  staticHandler: unknown,
  globalMiddleware: readonly unknown[],
  rules: Rules,
  config: RequestPipeline.NextConfig,
  request: Pick<typeof RequestPipeline, "staticFileHeadersFrom" | "applyStaticHeaders" | "reportHeaderRule" | "HeaderRuleError" | "ruleErrorResponse">,
  filesServedElsewhere = false,
) => definePlugin((nitroApp) => {
  installStaticHeaders(nitroApp, staticHandler, globalMiddleware, rules, config, request, filesServedElsewhere);
});
