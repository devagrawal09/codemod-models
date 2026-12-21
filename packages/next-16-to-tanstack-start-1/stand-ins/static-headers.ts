// next.config's headers() on the public files and build assets Nitro's static handler answers, as Next.js applies
// them to every response, together with Next.js's static Range handling. Written by the Next.js to TanStack Start codemod; installed for every app (static-proxy.ts
// calls installStaticHeaders too). Headers only, decided by who answered: the static handler Nitro registered (the
// function itself, found by identity in the server's middleware) is wrapped in place, and its own successful answer
// for a file gets the rules. Whatever answers before it (a route rule, a request hook), after it, or instead of it
// when it fails (an error handler) is untouched. With no headers() rules nothing of next.config's is added.
// Independently, nitro.fetch is wrapped in the built/dev server to refuse hidden files from public/, as Next.js does:
// Nitro serves public files before the page handler and doesn't ignore dotfiles. With rules it is also wrapped so
// an answer the server entry never saw (a route another plugin registered with Nitro) carries them too.
import { definePlugin } from "nitro";
import { fileURLToPath } from "node:url";
import type * as RequestPipeline from "./next/request.ts";
// eslint-disable-next-line @typescript-eslint/ban-ts-comment -- an error only where the tsconfig disallows the extension, so @ts-expect-error can fail
// @ts-ignore Native Node needs the extension even when the app's tsconfig disallows it.
import * as staticHandlers from "./static-handler.ts";
// eslint-disable-next-line @typescript-eslint/ban-ts-comment -- an error only where the tsconfig disallows the extension, so @ts-expect-error can fail
// @ts-ignore Native Node needs the extension even when the app's tsconfig disallows it.
import * as publicPaths from "./static-proxy-path.ts";

const { installStaticHeaders } = staticHandlers;
const { hiddenPublicFile, hiddenPublicFileResponse } = publicPaths;
type Rules = RequestPipeline.HeaderRules;

export default (
  staticHandler: unknown,
  globalMiddleware: readonly unknown[],
  rules: Rules,
  config: RequestPipeline.NextConfig,
  request: Pick<typeof RequestPipeline, "staticFileHeadersFrom" | "applyStaticHeaders" | "reportHeaderRule" | "HeaderRuleError" | "ruleErrorResponse" | "claimRuleHeaders" | "otherAnswersWithRuleHeaders">,
  filesServedElsewhere = false,
  publicMime?: staticHandlers.PublicMimeProfile,
) => definePlugin((nitroApp) => {
  installStaticHeaders(nitroApp, staticHandler, globalMiddleware, rules, config, request, filesServedElsewhere, undefined, publicMime);
  const app = nitroApp as { fetch: (request: Request) => Response | Promise<Response> };
  // Every other answer the server gives without the server entry (a route another plugin registered, a route rule,
  // Nitro's error handler) gets the rules too, as Next.js sends them with every response. Nothing is wrapped without rules.
  app.fetch = request.otherAnswersWithRuleHeaders(rules, config, app.fetch);
  // Nitro's own dev and built static serving answers public files before the page handler; refuse hidden
  // files from public/ (Next.js never serves them), including when this app has no headers() rules.
  const isDev = import.meta.env.DEV;
  const main = (globalThis as { __nitro_main__?: string }).__nitro_main__;
  const dir = isDev ? process.env.NEXT_TO_START_DEV_PUBLIC_DIR : main && fileURLToPath(new URL("../public/", main));
  if (!dir) return;
  const base = config.basePath ?? "";
  const fetch = app.fetch;
  app.fetch = (incoming) => {
    if ((incoming.method === "GET" || incoming.method === "HEAD") &&
        hiddenPublicFile(dir, base, new URL(incoming.url).pathname))
      return Promise.resolve(hiddenPublicFileResponse(isDev));
    return fetch(incoming);
  };
});
