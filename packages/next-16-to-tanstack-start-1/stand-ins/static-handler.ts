// Nitro's static handler with Next.js's Range answers and next.config headers() on its own answers, wrapped in
// place (static-headers.ts, static-proxy.ts). Written by the Next.js to TanStack Start codemod. No Nitro import:
// the caller hands in the server, the handler Nitro registered and its global middleware.
import type * as RequestPipeline from "./next/request.ts";

type Rules = RequestPipeline.HeaderRules;
export type PublicMimeProfile = "next-send-html-js";

/** Restore the proven send defaults on an owned static file, not a response from app code or a rewrite rule. */
export function applyNextStaticMime(headers: Headers, pathname: string, profile?: PublicMimeProfile): void {
  if (profile !== "next-send-html-js") return;
  const value = headers.get("content-type");
  if (value === null) return;
  if (/\.html$/i.test(pathname) && /^text\/html(?:;\s*charset=utf-8)?$/i.test(value))
    headers.set("content-type", "text/html; charset=UTF-8");
  else if (/\.js$/i.test(pathname) && /^(?:text|application)\/javascript(?:;\s*charset=utf-8)?$/i.test(value))
    headers.set("content-type", "application/javascript; charset=UTF-8");
}
type Middleware = (this: unknown, event: StaticEvent, ...rest: unknown[]) => unknown;
/** What the wrapper reads of an H3 event: the request, and the response H3 will send. */
interface StaticEvent {
  req: Request;
  res: { status?: number; statusText?: string; headers: Headers };
}

const isThenable = (value: unknown): value is PromiseLike<unknown> =>
  typeof value === "object" && value !== null && typeof (value as { then?: unknown }).then === "function";

type Range = { start: number; end: number };

/** Next.js (send) handles a Range header only when it starts with `bytes=` (spaces allowed before it). */
export function isByteRangeRequest(request: Request): boolean {
  const range = request.headers.get("range");
  return range !== null && /^ *bytes=/.test(range);
}

/** range-parser, as Next.js vendors it in send: -2 no `=`, -1 unsatisfiable, else the ranges (combined when asked). */
function parseRange(size: number, header: string, combine: boolean): Range[] | number {
  const index = header.indexOf("=");
  if (index === -1) return -2;
  const result: Range[] = [];
  for (const part of header.slice(index + 1).split(",")) {
    const pieces = part.split("-");
    let start = parseInt(pieces[0] ?? "", 10);
    let end = parseInt(pieces[1] ?? "", 10);
    if (isNaN(start)) {
      start = size - end;
      end = size - 1;
    } else if (isNaN(end)) {
      end = size - 1;
    }
    if (end > size - 1) end = size - 1;
    if (isNaN(start) || isNaN(end) || start > end || start < 0) continue;
    result.push({ start, end });
  }
  if (result.length < 1) return -1;
  if (!combine) return result;
  const ordered = result.map((range, index) => ({ ...range, index })).sort((a, b) => a.start - b.start);
  let last = 0;
  for (let i = 1; i < ordered.length; i++) {
    const range = ordered[i];
    const current = ordered[last];
    if (!range || !current) continue;
    if (range.start > current.end + 1) ordered[++last] = range;
    else if (range.end > current.end) {
      current.end = range.end;
      current.index = Math.min(current.index, range.index);
    }
  }
  ordered.length = last + 1;
  return ordered.sort((a, b) => a.index - b.index).map(({ start, end }) => ({ start, end }));
}

const parseHttpDate = (value: string | null | undefined): number => {
  const parsed = value && Date.parse(value);
  return typeof parsed === "number" ? parsed : NaN;
};

/** send's isRangeFresh: If-Range with a quote matches the response's ETag; otherwise Last-Modified <= its date. */
function isRangeFresh(request: Request, headers: Headers): boolean {
  const ifRange = request.headers.get("if-range");
  if (!ifRange) return true;
  if (ifRange.indexOf('"') !== -1) {
    const etag = headers.get("etag");
    return Boolean(etag && ifRange.indexOf(etag) !== -1);
  }
  return parseHttpDate(headers.get("last-modified")) <= parseHttpDate(ifRange);
}

export type RangePlan =
  | { kind: "none" }
  | { kind: "full" }
  | { kind: "partial"; start: number; end: number }
  | { kind: "unsatisfiable" };

/**
 * What Next.js's send does with a File's bytes for this request and `size`: no Range (or not `bytes=`), the whole
 * file (multi-range that stays several ranges, or a stale If-Range), one range (206), or none satisfiable (416).
 * A single range that combines overlaps/adjacent ranges is 206; several disjoint ranges stream the whole file.
 */
export function nextRangePlan(request: Request, size: number, headers: Headers): RangePlan {
  const range = request.headers.get("range");
  if (range === null || !/^ *bytes=/.test(range)) return { kind: "none" };
  let parsed = parseRange(size, range, true);
  if (!isRangeFresh(request, headers)) parsed = -2;
  if (parsed === -1) return { kind: "unsatisfiable" };
  if (Array.isArray(parsed) && parsed.length === 1) {
    const only = parsed[0];
    if (only) return { kind: "partial", start: only.start, end: only.end };
  }
  return { kind: "full" };
}

/** The bytes of a Nitro asset answer, if it is one this wrapper can slice. */
function bytesOf(value: unknown): Uint8Array | null {
  if (typeof value === "string") return new TextEncoder().encode(value);
  if (value instanceof Uint8Array) return value;
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  if (ArrayBuffer.isView(value)) return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
  return null;
}

/** One range of a web ReadableStream, inclusive of `end`, as send streams it for 206. */
function rangeStream(body: ReadableStream<Uint8Array>, start: number, end: number): ReadableStream<Uint8Array> {
  const reader = body.getReader();
  let position = 0;
  let done = false;
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      if (done) return;
      while (true) {
        const read = await reader.read();
        if (read.done) {
          done = true;
          controller.close();
          return;
        }
        const chunk = read.value;
        const chunkStart = position;
        position += chunk.byteLength;
        const from = Math.max(0, start - chunkStart);
        const to = Math.min(chunk.byteLength, end + 1 - chunkStart);
        if (from < to) {
          controller.enqueue(chunk.subarray(from, to));
          if (position > end) {
            done = true;
            controller.close();
            await reader.cancel().catch(() => {});
          }
          return;
        }
      }
    },
    cancel(reason) {
      done = true;
      return reader.cancel(reason);
    },
  });
}

/**
 * Next.js 16's answer to an unsatisfiable Range on a static file (send rejects with 416 after setting Content-Range;
 * router-server renders its error page at that status). Its exact status and headers are pinned by tests.
 */
export type RangeErrorMode = "built" | "dev";

/**
 * Next.js 16's answer to an unsatisfiable Range on a static file. In a production build of an App Router-only app
 * (no pages/_error to render status 416), Next.js's error fallback answers 500 "Internal Server Error" while
 * keeping the static handler's metadata and Content-Range (measured on 16.2); its ETag is Next.js's generateETag
 * of that body. In dev Next.js renders its error page at 416 (different headers/body, recorded in the README/report);
 * this returns a simple 416 there.
 */
export function rangeNotSatisfiableAnswer(size: number, base?: Headers, mode: RangeErrorMode = "built"): { status: number; statusText: string; headers: Headers; body: string } {
  const headers = new Headers();
  if (mode === "built") {
    const body = "Internal Server Error";
    headers.set("accept-ranges", "bytes");
    headers.set("cache-control", "private, no-cache, no-store, max-age=0, must-revalidate");
    headers.set("content-length", String(new TextEncoder().encode(body).byteLength));
    headers.set("content-range", `bytes */${size}`);
    headers.set("content-type", "text/plain; charset=UTF-8");
    headers.set("etag", '"66fci67lppl"');
    const modified = base?.get("last-modified");
    if (modified) headers.set("last-modified", modified);
    headers.set("vary", "Accept-Encoding");
    return { status: 500, statusText: "Internal Server Error", headers, body };
  }
  if (base) for (const [key, value] of base) if (key === "etag" || key === "last-modified") headers.append(key, value);
  headers.set("content-range", `bytes */${size}`);
  headers.set("cache-control", "private, no-cache, no-store, max-age=0, must-revalidate");
  headers.set("accept-ranges", "bytes");
  headers.set("content-type", "text/html; charset=utf-8");
  const body = `<!DOCTYPE html><html><head><meta charSet="utf-8"/><title>416: Range Not Satisfiable</title></head><body><h1>416</h1><p>Range Not Satisfiable</p></body></html>`;
  headers.set("content-length", String(new TextEncoder().encode(body).byteLength));
  return { status: 416, statusText: "Range Not Satisfiable", headers, body };
}

export function rangeNotSatisfiable(size: number, base?: Headers, mode: RangeErrorMode = "built"): Response {
  const answer = rangeNotSatisfiableAnswer(size, base, mode);
  return new Response(answer.body, { status: answer.status, statusText: answer.statusText, headers: answer.headers });
}

/**
 * Next.js's Range answer for a 200 file response from the static server (serve(), in dev or for proxy-covered files):
 * Accept-Ranges always, and 206 with Content-Range/Content-Length (a sliced stream), 416 with Content-Range, or the
 * whole file for a multi-range/stale If-Range, as Next.js's send does. `request` must have led to an identity answer
 * (the caller asks srvx for one when a bytes Range is present), as Next.js never compresses static files.
 */
export function withNextRange(request: Request, response: Response, mode: RangeErrorMode = "built"): Response {
  if (response.status === 304) {
    const headers = new Headers(response.headers);
    headers.set("accept-ranges", "bytes");
    return new Response(null, { status: 304, statusText: response.statusText, headers });
  }
  if (response.status !== 200) return response;
  const size = Number(response.headers.get("content-length"));
  if (!Number.isFinite(size)) return response;
  const headers = new Headers(response.headers);
  headers.set("accept-ranges", "bytes");
  const plan = nextRangePlan(request, size, response.headers);
  if (plan.kind === "unsatisfiable") {
    void response.body?.cancel().catch(() => {});
    const answer = rangeNotSatisfiable(size, response.headers, mode);
    return request.method === "HEAD" ? new Response(null, { status: answer.status, statusText: answer.statusText, headers: answer.headers }) : answer;
  }
  if (plan.kind === "partial") {
    headers.set("content-range", `bytes ${plan.start}-${plan.end}/${size}`);
    headers.set("content-length", String(plan.end - plan.start + 1));
    const body = request.method === "HEAD" || !response.body ? null : rangeStream(response.body, plan.start, plan.end);
    return new Response(body, { status: 206, statusText: "Partial Content", headers });
  }
  return new Response(request.method === "HEAD" ? null : response.body, { status: 200, statusText: response.statusText, headers });
}

/** A Request for the handler that won't pick a precompressed variant: Next.js's static files are the identity bytes. */
function identityRequest(request: Request): Request {
  const headers = new Headers(request.headers);
  headers.delete("accept-encoding");
  return new Request(request.url, { method: request.method, headers, signal: request.signal });
}

/** The event the handler sees for a Range request: the same event, with its req asking for identity bytes. */
function identityEvent(event: StaticEvent): StaticEvent {
  const request = identityRequest(event.req);
  return new Proxy(event, {
    get(target, property) {
      if (property === "req") return request;
      return Reflect.get(target, property, target);
    },
  });
}

/**
 * The static handler, wrapped: called unchanged (the same `this`, the same arguments; a `bytes=` Range request gets
 * the identity representation), and only its successful, non-fallthrough result (a value; undefined means "not a
 * file of mine") gets Next.js's Range answer and `headersFor`'s headers on the response it's about to make. A throw or
 * a rejection (a file it couldn't read) passes on as it was, with nothing added. A file never goes out without a
 * header the app configured: if they can't be produced (request.ts's HeaderRuleError: a param filled with bytes no
 * response can carry), the answer is `failed()` instead (a 500 no cache keeps, as request.ts's ruleErrorResponse),
 * with nothing the handler set on the response, reported once per rule.
 */
export function wrapStaticHandler(
  original: Middleware,
  headersFor: (request: Request) => Headers,
  apply: (target: Headers, add: Headers) => unknown,
  onError: (error: unknown) => void = () => {},
  failed?: () => Response,
  publicMime?: PublicMimeProfile,
  buildAssetsPath?: string,
): Middleware {
  return function nextToStartStaticHeaders(this: unknown, event: StaticEvent, ...rest: unknown[]) {
    const explicitContentType = event.res.headers.has("content-type");
    const settle = (result: unknown): unknown => {
      if (result === undefined) return result;
      const status = event.res.status ?? 200;
      const headers = event.res.headers;
      let body = result;
      if (publicMime && !explicitContentType && (status === 200 || status === 206)) {
        const pathname = new URL(event.req.url).pathname;
        if (!buildAssetsPath || !pathname.startsWith(buildAssetsPath)) applyNextStaticMime(headers, pathname, publicMime);
      }
      if (status === 200 || status === 304) headers.set("accept-ranges", "bytes");
      if (status === 200 && isByteRangeRequest(event.req)) {
        const bytes = bytesOf(result);
        if (bytes) {
          const plan = nextRangePlan(event.req, bytes.byteLength, headers);
          if (plan.kind === "unsatisfiable") {
            const answer = rangeNotSatisfiableAnswer(bytes.byteLength, headers, "built");
            const answerHeaders = new Headers(answer.headers);
            try {
              apply(answerHeaders, headersFor(event.req));
            } catch (error) {
              onError(error);
              if (!failed) throw error;
              for (const name of Array.from(headers.keys())) headers.delete(name);
              return failed();
            }
            return new Response(event.req.method === "HEAD" ? null : answer.body, { status: answer.status, statusText: answer.statusText, headers: answerHeaders });
          }
          if (plan.kind === "partial") {
            event.res.status = 206;
            event.res.statusText = "Partial Content";
            headers.set("content-range", `bytes ${plan.start}-${plan.end}/${bytes.byteLength}`);
            headers.set("content-length", String(plan.end - plan.start + 1));
            body = bytes.subarray(plan.start, plan.end + 1);
          }
        }
      }
      try {
        apply(headers, headersFor(event.req));
      } catch (error) {
        onError(error);
        // Nothing of the file's (or the rules') goes out with a failed answer.
        for (const name of Array.from(headers.keys())) headers.delete(name);
        if (!failed) throw error;
        return failed();
      }
      return body;
    };
    const range = (event.req.method === "GET" || event.req.method === "HEAD") && isByteRangeRequest(event.req);
    const result = original.call(this, range ? identityEvent(event) : event, ...rest);
    return isThenable(result) ? Promise.resolve(result).then(settle) : settle(result);
  };
}

/** What happened when installing: wrapped, nothing to do, or why not. */
export type StaticHeadersInstall = "wrapped" | "no rules" | "dev" | "served elsewhere";

/**
 * Wraps Nitro's registered static handler in the app's middleware (h3["~middleware"], where Nitro pushes its
 * globalMiddleware by identity): always for Next.js's Range answers, and with header rules also for
 * next.config headers(). With header rules and no handler to wrap (serveStatic off, or the handler not in the live
 * middleware), public files would go out without the app's headers: the server doesn't start, unless the app says
 * its files are served elsewhere (`filesServedElsewhere` in src/start/static-headers-entry.ts), where the rules have
 * to be checked at the layer that serves them (README). With no rules and no live handler, there is nothing to wrap.
 */
export function installStaticHeaders(
  nitroApp: unknown,
  staticHandler: unknown,
  globalMiddleware: readonly unknown[],
  rules: Rules,
  config: RequestPipeline.NextConfig,
  { staticFileHeadersFrom, applyStaticHeaders, reportHeaderRule, HeaderRuleError, ruleErrorResponse, claimRuleHeaders }: Pick<typeof RequestPipeline, "staticFileHeadersFrom" | "applyStaticHeaders" | "reportHeaderRule" | "HeaderRuleError" | "ruleErrorResponse"> & Partial<Pick<typeof RequestPipeline, "claimRuleHeaders">>,
  filesServedElsewhere = false,
  entry = "src/start/static-headers-entry.ts",
  publicMime?: PublicMimeProfile,
  buildAssetsPath = "/assets/",
): StaticHeadersInstall {
  // vite dev serves public files itself (static-headers-dev.ts).
  if ((import.meta as { env?: { DEV?: boolean } }).env?.DEV === true) return "dev";
  const middleware = (nitroApp as { h3?: { "~middleware"?: unknown[] } }).h3?.["~middleware"];
  const registered = typeof staticHandler === "function" && globalMiddleware.includes(staticHandler);
  const index = registered && middleware ? middleware.indexOf(staticHandler) : -1;
  if (!middleware || index < 0) {
    if (rules.length === 0) return "no rules";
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
  // Asked for only when the handler answered with a file: that answer's headers are decided here, under the static
  // policy, so the server-wide pass (request.ts's otherAnswersWithRuleHeaders) leaves it alone.
  const headersFor = (request: Request) => {
    claimRuleHeaders?.();
    return rules.length === 0 ? new Headers() : staticFileHeadersFrom(rules, request, config);
  };
  middleware[index] = wrapStaticHandler(staticHandler as Middleware, headersFor, applyStaticHeaders, report, ruleErrorResponse, publicMime, (config.basePath ?? "") + buildAssetsPath);
  return "wrapped";
}
