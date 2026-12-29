// Next.js's pages router API routes (pages/api/**) as TanStack Start server routes. Written by the
// Next.js to TanStack Start codemod. A handler keeps Next.js's (req, res) signature: srvx builds Node
// request and response objects from the web Request, the handler writes to them, and what it writes
// becomes the route's web Response. So next.config headers, proxy.ts and Start's middleware still
// apply to it, and a body the handler writes over time streams out as it is written.
//
// What Next.js's API resolver adds is ported from Next.js 16: req.query, req.cookies, the body
// parser (config.api.bodyParser and its sizeLimit), res.status/send/json/redirect and their ETags.
// Preview and draft mode and res.revalidate() have nothing to run on here: the codemod flags their
// uses, and calling one throws.
/*
The MIT License (MIT)

Copyright (c) 2025 Vercel, Inc.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
import type { IncomingMessage, ServerResponse } from "node:http";
import { decode as decodeForm } from "node:querystring";
import { ORIGINAL_COOKIE_HEADER as ORIGINAL_COOKIE } from "./next/internal-headers";
import { Stream } from "node:stream";
import { fetchNodeHandler } from "srvx/node";

export interface NextApiRequest extends IncomingMessage {
  query: Partial<{ [key: string]: string | string[] }>;
  cookies: Partial<{ [key: string]: string }>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Next.js's own type: API routes read req.body.field
  body: any;
  env: Partial<{ [key: string]: string }>;
  draftMode?: boolean;
  preview?: boolean;
  previewData?: string | false | object | undefined;
}

type Send<T> = (body: T) => void;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Next.js's own default
export type NextApiResponse<Data = any> = ServerResponse & {
  send: Send<Data>;
  json: Send<Data>;
  status: (statusCode: number) => NextApiResponse<Data>;
  redirect(url: string): NextApiResponse<Data>;
  redirect(status: number, url: string): NextApiResponse<Data>;
  setDraftMode: (options: { enable: boolean }) => NextApiResponse<Data>;
  setPreviewData: (data: object | string, options?: { maxAge?: number; path?: string }) => NextApiResponse<Data>;
  clearPreviewData: (options?: { path?: string }) => NextApiResponse<Data>;
  revalidate: (urlPath: string, opts?: { unstable_onlyGenerated?: boolean }) => Promise<void>;
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Next.js's own default
export type NextApiHandler<T = any> = (req: NextApiRequest, res: NextApiResponse<T>) => unknown | Promise<unknown>;

type FileSizeSuffix = `${"k" | "K" | "m" | "M" | "g" | "G" | "t" | "T" | "p" | "P"}${"b" | "B"}`;
export type SizeLimit = number | `${number}${FileSizeSuffix}`;

export type PageConfig = {
  api?: {
    responseLimit?: SizeLimit | boolean;
    bodyParser?: { sizeLimit?: SizeLimit } | false;
    externalResolver?: true;
  };
  env?: Array<string>;
  maxDuration?: number;
  runtime?: "nodejs" | "experimental-edge" | "edge" | undefined;
  unstable_runtimeJS?: false;
  unstable_JsPreload?: false;
};

/** One segment of the route's Next.js path: text, `[id]`, `[...slug]` or `[[...slug]]`. */
export type RouteSegment = string | { param: string; kind: "dynamic" | "catchAll" | "optionalCatchAll" };

export interface PagesApiRoute {
  /** The Next.js path's segments under `/`, as the codemod read them from the file's path. */
  segments: readonly RouteSegment[];
  /** The route module's `config` export: config.api.bodyParser is read from it, as Next.js does. */
  config?: unknown;
}


/** Next.js's ApiError: what it answers with the status and message. */
class ApiError extends Error {
  readonly statusCode: number;
  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}

/**
 * The handler for a route's `server.handlers.ANY`: every method reaches the API route, as in Next.js,
 * which leaves 405s to the handler.
 */
export function pagesApiHandler(handler: (req: never, res: never) => unknown, route: PagesApiRoute) {
  return async ({ request }: { request: Request }): Promise<Response> => {
    const url = new URL(request.url);
    // TanStack's splat route also matches the path without the splat, which Next.js's [...slug] doesn't serve.
    if (missingCatchAll(route.segments, url.pathname)) return new Response("Not Found", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
    const hasBody = request.method !== "GET" && request.method !== "HEAD";
    // A plain Request: srvx writes straight to the server's Node response when the request carries
    // one (`runtime.node`), and then src/server.ts's headers and cookies would never reach it.
    const plain = new Request(url, {
      method: request.method,
      headers: request.headers,
      body: hasBody ? request.body : undefined,
      signal: request.signal,
      ...(hasBody ? { duplex: "half" } : {}),
    } as RequestInit);
    // srvx hands back the Response once the handler writes its head, so a body written over time
    // streams. Not returning the handler's promise is what lets srvx answer before the handler ends.
    let nodeRes: ServerResponse | undefined;
    const response = await fetchNodeHandler((req: IncomingMessage, res: ServerResponse) => {
      nodeRes = res;
      void resolve(req as NextApiRequest, res as NextApiResponse, handler as NextApiHandler, route, url);
    }, plain);
    // A HEAD answer has no body, so it waits for the handler to end. Start strips a HEAD response's
    // body by rebuilding the response, which loses this one's status on Nitro's Node server.
    if (request.method === "HEAD") {
      await response.arrayBuffer();
      return new Response(null, { status: response.status, statusText: response.statusText, headers: response.headers });
    }
    return response.body && nodeRes ? withAbortableBody(response, response.body, nodeRes) : response;
  };
}

/**
 * The response with its body read through a stream of our own. When the client goes away (or Start
 * drops a HEAD response's body) the Node response is destroyed, as a closed socket would under
 * Next.js; cancelling srvx's stream instead makes its later end() throw.
 */
function withAbortableBody(response: Response, responseBody: ReadableStream<Uint8Array>, res: ServerResponse): Response {
  const reader = responseBody.getReader();
  const body = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const { done, value } = await reader.read();
        if (done) controller.close();
        else controller.enqueue(value);
      } catch (error) {
        controller.error(error);
      }
    },
    cancel() {
      if (!res.writableFinished) res.destroy();
    },
  });
  return new Response(body, { status: response.status, statusText: response.statusText, headers: response.headers });
}

async function resolve(req: NextApiRequest, res: NextApiResponse, handler: NextApiHandler, route: PagesApiRoute, url: URL): Promise<void> {
  try {
    // A body the handler leaves unread is read and dropped once it answers, as Node.js's server does,
    // so the connection can serve the next request.
    res.once("finish", () => {
      if (!req.complete) req.resume();
    });
    const params = paramsOf(route.segments, url.pathname);
    // Next.js hands the handler the URL with its query re-serialized (`?q=a%20b` reads `?q=a+b`),
    // without search params named like the route's params, which the route's values replace.
    const search = new URLSearchParams(url.search);
    for (const name of Object.keys(params)) search.delete(name);
    req.url = url.pathname + (search.size ? `?${search}` : "");
    // Next.js gives API routes the browser's cookies, not the ones proxy.ts set (src/start/next/request.ts adds those for the app router).
    const original = req.headers[ORIGINAL_COOKIE];
    if (typeof original === "string") {
      if (original) req.headers.cookie = original;
      else delete req.headers.cookie;
    }
    Reflect.deleteProperty(req.headers, ORIGINAL_COOKIE);
    setLazyProp(req, "cookies", () => parseCookies(req.headers.cookie));
    Object.defineProperty(req, "query", { value: { ...searchQuery(url.searchParams), ...params }, writable: true, enumerable: true, configurable: true });
    // No preview cookie can be set here, so a request is never in preview or draft mode.
    setLazyProp(req, "previewData", () => false);
    setLazyProp(req, "preview", () => undefined);
    setLazyProp(req, "draftMode", () => undefined);
    const parser = (route.config as PageConfig | undefined)?.api?.bodyParser;
    if (parser !== false && !req.body) req.body = await parseBody(req, (parser && parser.sizeLimit) || "1mb");
    res.status = (statusCode) => {
      res.statusCode = statusCode;
      return res;
    };
    res.send = (data) => sendData(req, res, data);
    res.json = (data) => {
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.send(JSON.stringify(data));
    };
    res.redirect = (statusOrUrl: number | string, location?: string) => redirect(res, statusOrUrl, location);
    const unsupported = (name: string) => () => {
      throw new Error(`res.${name}() has no TanStack Start equivalent: Next.js's preview, draft mode and on-demand revalidation aren't migrated`);
    };
    res.setDraftMode = unsupported("setDraftMode");
    res.setPreviewData = unsupported("setPreviewData");
    res.clearPreviewData = unsupported("clearPreviewData");
    res.revalidate = async () => unsupported("revalidate")();
    await handler(req, res);
  } catch (error) {
    if (error instanceof ApiError) return sendError(res, error.statusCode, error.message);
    console.error(error);
    if (res.headersSent) res.destroy(error as Error);
    else sendError(res, 500, "Internal Server Error");
  }
}

function sendError(res: ServerResponse, statusCode: number, message: string): void {
  res.statusCode = statusCode;
  res.statusMessage = message;
  res.end(message);
}

function setLazyProp<T extends object>(target: T, prop: string, getter: () => unknown): void {
  Object.defineProperty(target, prop, {
    configurable: true,
    enumerable: true,
    get: () => {
      const value = getter();
      Object.defineProperty(target, prop, { configurable: true, enumerable: true, writable: true, value });
      return value;
    },
    set: (value) => Object.defineProperty(target, prop, { configurable: true, enumerable: true, writable: true, value }),
  });
}

/** Next.js's query from the URL: one value is a string, repeated keys an array. */
function searchQuery(search: URLSearchParams): Record<string, string | string[]> {
  const query: Record<string, string | string[]> = {};
  for (const [key, value] of search) {
    const existing = query[key];
    if (existing === undefined) query[key] = value;
    else if (Array.isArray(existing)) existing.push(value);
    else query[key] = [existing, value];
  }
  return query;
}

/** The route's params from the request's path, each segment URL-decoded, as Next.js reads them. */
export function paramsOf(segments: readonly RouteSegment[], pathname: string): Record<string, string | string[]> {
  const parts = pathname.split("/").filter(Boolean);
  const params: Record<string, string | string[]> = {};
  const decode = (part: string) => {
    try {
      return decodeURIComponent(part);
    } catch {
      throw new ApiError(400, "Bad Request");
    }
  };
  for (let i = 0; i < segments.length; i++) {
    const segment = segments[i];
    if (segment === undefined || typeof segment === "string") continue;
    if (segment.kind === "dynamic") params[segment.param] = decode(parts[i] ?? "");
    else {
      const rest = parts.slice(i).map(decode);
      if (rest.length || segment.kind === "catchAll") params[segment.param] = rest;
    }
  }
  return params;
}

/** A `[...slug]` route asked for without any segment for the slug. */
function missingCatchAll(segments: readonly RouteSegment[], pathname: string): boolean {
  const index = segments.findIndex((segment) => typeof segment !== "string" && segment.kind === "catchAll");
  return index >= 0 && pathname.split("/").filter(Boolean).length <= index;
}

/** The `cookie` package's parse, which Next.js uses: the first of a repeated name wins. */
function parseCookies(header: string | undefined): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!header) return cookies;
  for (const pair of header.split(/; */)) {
    const index = pair.indexOf("=");
    if (index < 0) continue;
    const key = pair.slice(0, index).trim();
    let value = pair.slice(index + 1).trim();
    if (value.startsWith('"')) value = value.slice(1, -1);
    if (cookies[key] !== undefined) continue;
    try {
      cookies[key] = decodeURIComponent(value);
    } catch {
      cookies[key] = value;
    }
  }
  return cookies;
}

const BYTE_UNITS: Record<string, number> = { b: 1, kb: 1 << 10, mb: 1 << 20, gb: 1 << 30, tb: 1024 ** 4, pb: 1024 ** 5 };

/** The `bytes` package's parse, which raw-body applies to Next.js's sizeLimit. NaN means no limit. */
export function parseBytes(limit: SizeLimit | string): number {
  if (typeof limit === "number") return limit;
  const match = /^((-|\+)?(\d+(?:\.\d+)?)) *(kb|mb|gb|tb|pb)$/i.exec(limit);
  return match ? Math.floor((BYTE_UNITS[(match[4] ?? "").toLowerCase()] ?? 1) * parseFloat(match[1] ?? "")) : Math.floor(parseInt(limit, 10));
}

const TYPE = /^[!#$%&'*+.^_`|~0-9A-Za-z-]+\/[!#$%&'*+.^_`|~0-9A-Za-z-]+$/;
// A vertical tab is allowed in a quoted value. It is spelled as a code point: lint rejects a control
// character written in a regex (no-control-regex), and this pattern is the content-type package's, which has one.
const VT = String.fromCharCode(0x0b);
const PARAM = new RegExp(String.raw`; *([!#$%&'*+.^_\`|~0-9A-Za-z-]+) *= *("(?:[${VT}\x20\x21\x23-\x5b\x5d-\x7e\x80-\xff]|\\[${VT}\x20-\xff])*"|[!#$%&'*+.^_\`|~0-9A-Za-z-]+) *`, "g");
const QUOTED_PAIR = new RegExp(String.raw`\\([${VT}\x20-\xff])`, "g");

/** The `content-type` package's parse; Next.js reads a header it rejects as text/plain. */
function contentType(header: string): { type: string; charset: string | undefined } {
  const plain = { type: "text/plain", charset: undefined };
  let index = header.indexOf(";");
  const type = (index === -1 ? header : header.slice(0, index)).trim();
  if (!TYPE.test(type)) return plain;
  const parameters: Record<string, string> = {};
  if (index !== -1) {
    PARAM.lastIndex = index;
    let match: RegExpExecArray | null;
    while ((match = PARAM.exec(header))) {
      if (match.index !== index) return plain;
      index += match[0].length;
      const value = match[2] ?? "";
      parameters[(match[1] ?? "").toLowerCase()] = value.startsWith('"') ? value.slice(1, -1).replace(QUOTED_PAIR, "$1") : value;
    }
    if (index !== header.length) return plain;
  }
  return { type: type.toLowerCase(), charset: parameters["charset"] };
}

/** The request body, up to `max` bytes. Past it, the rest is read and dropped, so the connection can serve the next request. */
function readBody(req: IncomingMessage, max: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let received = 0;
    const done = () => {
      req.off("data", onData);
      req.off("end", onEnd);
      req.off("error", onError);
    };
    const onData = (chunk: Buffer) => {
      received += chunk.length;
      // A limit `bytes` can't read is NaN, which raw-body never exceeds.
      if (!(received > max)) return void chunks.push(chunk);
      done();
      req.resume();
      reject(new ApiError(413, ""));
    };
    const onEnd = () => {
      done();
      resolve(Buffer.concat(chunks));
    };
    const onError = () => {
      done();
      reject(new ApiError(400, "Invalid body"));
    };
    req.on("data", onData);
    req.on("end", onEnd);
    req.on("error", onError);
  });
}

/** Next.js's body parser: JSON, urlencoded forms, else the text, read up to `limit`. */
async function parseBody(req: IncomingMessage, limit: SizeLimit): Promise<unknown> {
  const { type, charset } = contentType(req.headers["content-type"] || "text/plain");
  let raw: Buffer;
  try {
    raw = await readBody(req, parseBytes(limit));
  } catch (error) {
    if ((error as ApiError).statusCode === 413) throw new ApiError(413, `Body exceeded ${limit} limit`);
    throw error;
  }
  let body: string;
  try {
    body = decodeText(raw, charset ?? "utf-8");
  } catch {
    throw new ApiError(400, "Invalid body");
  }
  if (type === "application/json" || type === "application/ld+json") {
    if (body.length === 0) return {};
    try {
      return JSON.parse(body);
    } catch {
      throw new ApiError(400, "Invalid JSON");
    }
  }
  if (type === "application/x-www-form-urlencoded") return decodeForm(body);
  return body;
}

/** raw-body decodes with iconv-lite, which reads latin1 as ISO-8859-1 and drops a BOM. */
function decodeText(buffer: Buffer, charset: string): string {
  const name = charset.toLowerCase();
  if (name === "latin1" || name === "iso-8859-1" || name === "binary") return buffer.toString("latin1");
  return new TextDecoder(name).decode(buffer);
}

function redirect(res: NextApiResponse, statusOrUrl: number | string, url?: string): NextApiResponse {
  if (typeof statusOrUrl === "string") {
    url = statusOrUrl;
    statusOrUrl = 307;
  }
  if (typeof statusOrUrl !== "number" || typeof url !== "string") {
    throw new Error("Invalid redirect arguments. Please use a single argument URL, e.g. res.redirect('/destination') or use a status code and URL, e.g. res.redirect(307, '/destination').");
  }
  res.writeHead(statusOrUrl, { Location: url });
  res.write(url);
  res.end();
  return res;
}

/** Next.js's res.send(): streams piped, JSON-like values stringified, an ETag on what it sends whole. */
function sendData(req: IncomingMessage, res: ServerResponse, body: unknown): void {
  if (body === null || body === undefined) {
    res.end();
    return;
  }
  if (res.statusCode === 204 || res.statusCode === 304) {
    res.removeHeader("Content-Type");
    res.removeHeader("Content-Length");
    res.removeHeader("Transfer-Encoding");
    res.end();
    return;
  }
  const type = res.getHeader("Content-Type");
  if (body instanceof Stream) {
    if (!type) res.setHeader("Content-Type", "application/octet-stream");
    body.pipe(res);
    return;
  }
  const jsonLike = ["object", "number", "boolean"].includes(typeof body);
  const text = jsonLike ? JSON.stringify(body) : (body as string);
  const etag = generateETag(text);
  res.setHeader("ETag", etag);
  if (fresh(req.headers, etag)) {
    res.statusCode = 304;
    res.end();
    return;
  }
  if (Buffer.isBuffer(body)) {
    if (!type) res.setHeader("Content-Type", "application/octet-stream");
    res.setHeader("Content-Length", body.length);
    res.end(body);
    return;
  }
  if (jsonLike) res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Content-Length", Buffer.byteLength(text));
  res.end(text);
}

/** Next.js's ETag: a 52-bit FNV-1a hash of the payload and its length (a Buffer's is its JSON's). */
function generateETag(text: string): string {
  let i = 0, t0: number, v0 = 0x2325, t1: number, v1 = 0x8422, t2: number, v2 = 0x9ce4, t3: number, v3 = 0xcbf2;
  while (i < text.length) {
    v0 ^= text.charCodeAt(i++);
    t0 = v0 * 435;
    t1 = v1 * 435;
    t2 = v2 * 435;
    t3 = v3 * 435;
    t2 += v0 << 8;
    t3 += v1 << 8;
    t1 += t0 >>> 16;
    v0 = t0 & 65535;
    t2 += t1 >>> 16;
    v1 = t1 & 65535;
    v3 = (t3 + (t2 >>> 16)) & 65535;
    v2 = t2 & 65535;
  }
  const hash = (v3 & 15) * 281474976710656 + v2 * 4294967296 + v1 * 65536 + (v0 ^ (v3 >> 4));
  return `"${hash.toString(36)}${text.length.toString(36)}"`;
}

/** The `fresh` package, as Next.js calls it with only an ETag: does If-None-Match already have it? */
function fresh(headers: IncomingMessage["headers"], etag: string): boolean {
  const modifiedSince = headers["if-modified-since"];
  const noneMatch = headers["if-none-match"];
  if (!modifiedSince && !noneMatch) return false;
  const cacheControl = headers["cache-control"];
  if (cacheControl && /(?:^|,)\s*?no-cache\s*?(?:,|$)/.test(cacheControl)) return false;
  if (noneMatch && noneMatch !== "*") {
    const matches = noneMatch.split(",").map((token) => token.trim());
    if (!matches.some((match) => match === etag || match === `W/${etag}` || `W/${match}` === etag)) return false;
  }
  // No Last-Modified, so an If-Modified-Since is always stale.
  if (modifiedSince) return false;
  return true;
}
