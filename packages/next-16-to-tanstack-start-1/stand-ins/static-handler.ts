// Nitro's static handler with next.config's headers() on its own answers, wrapped in place (static-headers.ts,
// static-proxy.ts). Written by the Next.js to TanStack Start codemod. No Nitro import: the caller hands in the
// server, the handler Nitro registered and its global middleware.
import type * as RequestPipeline from "./next/request.ts";

type Rules = RequestPipeline.HeaderRules;
type Middleware = (this: unknown, event: StaticEvent, ...rest: unknown[]) => unknown;
/** What the wrapper reads of an H3 event: the request, and the headers the response will be made with. */
interface StaticEvent {
  req: Request;
  res: { headers: Headers };
}

const isThenable = (value: unknown): value is PromiseLike<unknown> =>
  typeof value === "object" && value !== null && typeof (value as { then?: unknown }).then === "function";

/**
 * The static handler, wrapped: called unchanged (the same `this`, the same arguments), and only its successful,
 * non-fallthrough result (a value; undefined means "not a file of mine") gets `headersFor`'s headers on the response
 * it's about to make. A throw or a rejection (a file it couldn't read) passes on as it was, with nothing added. A file
 * never goes out without a header the app configured: if they can't be produced (request.ts's HeaderRuleError: a
 * param filled with bytes no response can carry), the answer is `failed()` instead (a 500 no cache keeps, as
 * request.ts's ruleErrorResponse), with nothing the handler set on the response, reported once per rule.
 */
export function wrapStaticHandler(
  original: Middleware,
  headersFor: (request: Request) => Headers,
  apply: (target: Headers, add: Headers) => unknown,
  onError: (error: unknown) => void = () => {},
  failed?: () => Response,
): Middleware {
  return function nextToStartStaticHeaders(this: unknown, event: StaticEvent, ...rest: unknown[]) {
    const settle = (result: unknown) => {
      if (result !== undefined)
        try {
          apply(event.res.headers, headersFor(event.req));
        } catch (error) {
          onError(error);
          if (!failed) throw error;
          // Nothing of the file's goes with it (its type, length, validators): H3 sends the returned Response as it is.
          for (const name of [...event.res.headers.keys()]) event.res.headers.delete(name);
          return failed();
        }
      return result;
    };
    const result = original.call(this, event, ...rest);
    return isThenable(result) ? Promise.resolve(result).then(settle) : settle(result);
  };
}

/** What happened when installing: wrapped, nothing to do, or why not. */
export type StaticHeadersInstall = "wrapped" | "no rules" | "dev" | "served elsewhere";

/**
 * Wraps Nitro's registered static handler in the app's middleware (h3["~middleware"], where Nitro pushes its
 * globalMiddleware by identity). With header rules and no handler to wrap (serveStatic off, or the handler not in the
 * live middleware), public files would go out without the app's headers: the server doesn't start, unless the app
 * says its files are served elsewhere (`filesServedElsewhere` in src/start/static-headers-entry.ts), where the rules
 * have to be checked at the layer that serves them (README).
 */
export function installStaticHeaders(
  nitroApp: unknown,
  staticHandler: unknown,
  globalMiddleware: readonly unknown[],
  rules: Rules,
  config: RequestPipeline.NextConfig,
  { staticFileHeadersFrom, applyStaticHeaders, reportHeaderRule, HeaderRuleError, ruleErrorResponse }: Pick<typeof RequestPipeline, "staticFileHeadersFrom" | "applyStaticHeaders" | "reportHeaderRule" | "HeaderRuleError" | "ruleErrorResponse">,
  filesServedElsewhere = false,
  entry = "src/start/static-headers-entry.ts",
): StaticHeadersInstall {
  if (rules.length === 0) return "no rules";
  // vite dev serves public files itself (static-headers-dev.ts).
  if ((import.meta as { env?: { DEV?: boolean } }).env?.DEV === true) return "dev";
  const middleware = (nitroApp as { h3?: { "~middleware"?: unknown[] } }).h3?.["~middleware"];
  const registered = typeof staticHandler === "function" && globalMiddleware.includes(staticHandler);
  const index = registered && middleware ? middleware.indexOf(staticHandler) : -1;
  if (!middleware || index < 0) {
    const why = registered ? "is registered but isn't in the server's live middleware (h3[\"~middleware\"]; a plugin replaced it)" : "isn't registered (serveStatic is off)";
    if (filesServedElsewhere) {
      console.warn(`[next-to-start] Nitro's static handler ${why}; this app says its public files are served elsewhere, so next.config headers() must be applied there`);
      return "served elsewhere";
    }
    const message = `[next-to-start] next.config has headers() rules, but Nitro's static handler ${why}, so public files would be sent without them. If another layer serves the files, set filesServedElsewhere in ${entry} and apply the rules there.`;
    console.error(message);
    if ((import.meta as { env?: { PROD?: boolean } }).env?.PROD === true) process.exit(1);
    throw new Error(message);
  }
  const report = (error: unknown) => {
    if (error instanceof HeaderRuleError) reportHeaderRule(error);
  };
  middleware[index] = wrapStaticHandler(staticHandler as Middleware, (request) => staticFileHeadersFrom(rules, request, config), applyStaticHeaders, report, ruleErrorResponse);
  return "wrapped";
}
