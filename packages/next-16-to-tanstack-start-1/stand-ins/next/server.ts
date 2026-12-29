// next/server for route handlers and the request boundary, on web Request and Response.
// Written by the Next.js to TanStack Start codemod.

export interface RequestCookie {
  name: string;
  value: string;
}

export interface ResponseCookie extends RequestCookie {
  path?: string;
  domain?: string;
  expires?: number | Date;
  maxAge?: number;
  httpOnly?: boolean;
  secure?: boolean;
  sameSite?: "strict" | "lax" | "none" | boolean;
  partitioned?: boolean;
  priority?: "low" | "medium" | "high";
}

type CookieInput = [name: string, value: string, options?: Partial<ResponseCookie>] | [cookie: ResponseCookie];

interface MiddlewareResponseInit extends ResponseInit {
  request?: { headers?: Headers };
}

type ConnectionScope = { request: { live: boolean }; handler?: { active: boolean } };
type ConnectionContext = {
  getStore(): ConnectionScope | undefined;
  run<T>(scope: ConnectionScope | undefined, callback: () => T): T;
};
const connectionContext = () =>
  (globalThis as { __nextToStartConnectionContext?: ConnectionContext }).__nextToStartConnectionContext;

/** Migrated route handlers run per request; there is no prerender to postpone. */
export async function connection(): Promise<void> {
  const scope = connectionContext()?.getStore();
  if (!scope?.request.live || !scope.handler?.active) throw new Error("connection() must be called in a request context");
}

/** A Next route handler must return a Response unless it throws a control-flow signal. */
export async function appRouteResponse(run: () => unknown): Promise<Response> {
  const context = connectionContext();
  const scope = context?.getStore();
  const handler = { active: true };
  const invoke = async () => {
    try {
      return await run();
    } finally {
      handler.active = false;
    }
  };
  const value = context && scope?.request.live && (!scope.handler || scope.handler.active)
    ? await context.run({ request: scope.request, handler }, invoke)
    : await invoke();
  if (!(value instanceof Response))
    throw new TypeError("A route handler must return a Response");
  return value;
}

const capitalized = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

const cookieOf = (args: CookieInput): ResponseCookie => (typeof args[0] === "string" ? { ...args[2], name: args[0], value: args[1] ?? "" } : args[0]);

function parseCookieHeader(header: string): Map<string, string> {
  const map = new Map<string, string>();
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index < 1) continue;
    try {
      map.set(part.slice(0, index).trim(), decodeURIComponent(part.slice(index + 1).trim()));
    } catch {
      map.set(part.slice(0, index).trim(), part.slice(index + 1).trim());
    }
  }
  return map;
}

/** A Set-Cookie header value, as Next.js's ResponseCookies writes it. */
export function serializeCookie(cookie: ResponseCookie): string {
  const parts = [`${cookie.name}=${encodeURIComponent(cookie.value)}`];
  if (cookie.path) parts.push(`Path=${cookie.path}`);
  if (cookie.expires !== undefined) parts.push(`Expires=${(typeof cookie.expires === "number" ? new Date(cookie.expires) : cookie.expires).toUTCString()}`);
  if (cookie.maxAge !== undefined) parts.push(`Max-Age=${cookie.maxAge}`);
  if (cookie.domain) parts.push(`Domain=${cookie.domain}`);
  if (cookie.secure) parts.push("Secure");
  if (cookie.httpOnly) parts.push("HttpOnly");
  if (cookie.sameSite) parts.push(`SameSite=${cookie.sameSite === true ? "Strict" : capitalized(cookie.sameSite)}`);
  if (cookie.partitioned) parts.push("Partitioned");
  if (cookie.priority) parts.push(`Priority=${capitalized(cookie.priority)}`);
  return parts.join("; ");
}

/** A request's cookies, read from and written back to its Cookie header. */
export class RequestCookies {
  readonly #headers: Headers;
  readonly #map: Map<string, string>;
  constructor(headers: Headers) {
    this.#headers = headers;
    this.#map = parseCookieHeader(headers.get("cookie") ?? "");
  }
  get size() {
    return this.#map.size;
  }
  get(name: string | RequestCookie): RequestCookie | undefined {
    const key = typeof name === "string" ? name : name.name;
    const value = this.#map.get(key);
    return value === undefined ? undefined : { name: key, value };
  }
  getAll(name?: string | RequestCookie): RequestCookie[] {
    const key = typeof name === "object" ? name.name : name;
    return [...this.#map].filter(([n]) => key === undefined || n === key).map(([n, value]) => ({ name: n, value }));
  }
  has(name: string): boolean {
    return this.#map.has(name);
  }
  set(...args: [name: string, value: string] | [cookie: RequestCookie]): this {
    const cookie = typeof args[0] === "string" ? { name: args[0], value: args[1] ?? "" } : args[0];
    this.#map.set(cookie.name, cookie.value);
    this.#write();
    return this;
  }
  delete(names: string | string[]): boolean | boolean[] {
    const results = [names].flat().map((name) => this.#map.delete(name));
    this.#write();
    return Array.isArray(names) ? results : (results[0] ?? false);
  }
  clear(): this {
    this.#map.clear();
    this.#write();
    return this;
  }
  [Symbol.iterator](): IterableIterator<[string, RequestCookie]> {
    return [...this.#map].map(([name, value]): [string, RequestCookie] => [name, { name, value }]).values();
  }
  toString(): string {
    return [...this.#map].map(([name, value]) => `${name}=${encodeURIComponent(value)}`).join("; ");
  }
  #write() {
    if (this.#map.size) this.#headers.set("cookie", this.toString());
    else this.#headers.delete("cookie");
  }
}

/** A response's cookies, written as its Set-Cookie headers. */
export class ResponseCookies {
  readonly #headers: Headers;
  readonly #map = new Map<string, ResponseCookie>();
  constructor(headers: Headers) {
    this.#headers = headers;
  }
  get(...args: [name: string] | [cookie: ResponseCookie]): ResponseCookie | undefined {
    return this.#map.get(typeof args[0] === "string" ? args[0] : args[0].name);
  }
  getAll(...args: [name?: string] | [cookie: ResponseCookie]): ResponseCookie[] {
    const key = typeof args[0] === "object" ? args[0].name : args[0];
    return [...this.#map.values()].filter((c) => key === undefined || c.name === key);
  }
  has(name: string): boolean {
    return this.#map.has(name);
  }
  set(...args: CookieInput): this {
    const cookie = cookieOf(args);
    this.#map.set(cookie.name, { path: "/", ...cookie });
    this.#write();
    return this;
  }
  delete(...args: [name: string] | [cookie: Omit<ResponseCookie, "value" | "expires">]): this {
    const cookie = typeof args[0] === "string" ? { name: args[0] } : args[0];
    return this.set({ path: "/", ...cookie, value: "", expires: new Date(0) });
  }
  [Symbol.iterator](): IterableIterator<[string, ResponseCookie]> {
    return this.#map[Symbol.iterator]();
  }
  toString(): string {
    return [...this.#map.values()].map(serializeCookie).join("; ");
  }
  #write() {
    // Keep Set-Cookie headers written directly, for cookies this store doesn't hold.
    const others = this.#headers.getSetCookie().filter((line) => !this.#map.has(line.slice(0, line.indexOf("="))));
    this.#headers.delete("set-cookie");
    for (const line of others) this.#headers.append("set-cookie", line);
    for (const cookie of this.#map.values()) this.#headers.append("set-cookie", serializeCookie(cookie));
  }
}

/**
 * Next.js's URL: a URL with clone(), and the app's basePath as Next.js's routing gives it: `pathname` is the path
 * without it (`/admin/` for `/base/admin/`), and `href` (what NextResponse.redirect serializes) puts it back in
 * front. No locale or buildId.
 */
export class NextURL extends URL {
  basePath = "";
  buildId: string | undefined;
  locale = "";
  defaultLocale: string | undefined;
  domainLocale: undefined;
  override get href(): string {
    if (!this.basePath) return super.href;
    const url = new URL(super.href);
    url.pathname = this.basePath + (url.pathname === "/" ? "" : url.pathname);
    return url.href;
  }
  override set href(value: string) {
    super.href = value;
    if (this.basePath && (this.pathname === this.basePath || this.pathname.startsWith(`${this.basePath}/`)))
      this.pathname = this.pathname.slice(this.basePath.length) || "/";
  }
  override toString(): string { return this.href; }
  override toJSON(): string { return this.href; }
  clone(): NextURL {
    const copy = new NextURL(super.href);
    copy.basePath = this.basePath;
    return copy;
  }
}

export class NextRequest extends Request {
  readonly nextUrl: NextURL;
  readonly cookies: RequestCookies;
  constructor(input: RequestInfo | URL, init?: RequestInit) {
    super(input, init);
    this.nextUrl = new NextURL(this.url);
    this.cookies = new RequestCookies(this.headers);
  }

  /** @deprecated Next.js removed this API in favor of URLPattern. */
  get page(): never {
    throw new Error("NextRequest.page has been removed. Use URLPattern instead.");
  }

  /** @deprecated Next.js removed this API in favor of userAgent(). */
  get ua(): never {
    throw new Error("NextRequest.ua has been removed. Use userAgent(request) instead.");
  }
}

/** The request a route handler gets, as a NextRequest. */
export function toNextRequest(request: Request): NextRequest {
  if (request instanceof NextRequest) return request;
  // The server's request may be a Request-like object rather than a native Request, so copy it by parts.
  const hasBody = request.method !== "GET" && request.method !== "HEAD";
  return new NextRequest(request.url, {
    method: request.method,
    headers: request.headers,
    body: hasBody ? request.body : undefined,
    signal: request.signal,
    ...(hasBody ? { duplex: "half" } : {}),
  } as RequestInit);
}

// Next.js's own header names, which tests of a proxy read.
const REWRITE = "x-middleware-rewrite";
const NEXT = "x-middleware-next";

export class NextResponse<Body = unknown> extends Response {
  declare readonly __body?: Body;
  #cookies?: ResponseCookies;

  get cookies(): ResponseCookies {
    return (this.#cookies ??= new ResponseCookies(this.headers));
  }

  static override json<JsonBody>(body: JsonBody, init?: ResponseInit): NextResponse<JsonBody> {
    const headers = new Headers(init?.headers);
    if (!headers.has("content-type")) headers.set("content-type", "application/json");
    return new NextResponse<JsonBody>(JSON.stringify(body), { ...init, headers });
  }

  static override redirect(url: string | URL, init?: number | ResponseInit): NextResponse {
    const status = typeof init === "number" ? init : (init?.status ?? 307);
    const headers = new Headers(typeof init === "object" ? init.headers : undefined);
    headers.set("location", String(url));
    return new NextResponse(null, { ...(typeof init === "object" ? init : {}), status, headers });
  }

  /** Continue to the route, with these request headers (`request.headers`) passed on. */
  static next(init?: MiddlewareResponseInit): NextResponse {
    const headers = new Headers(init?.headers);
    headers.set(NEXT, "1");
    const response = new NextResponse(null, { headers, status: init?.status ?? 200 });
    if (init?.request?.headers) setRequestOverrides(response, init.request.headers);
    return response;
  }

  static rewrite(url: string | URL, init?: MiddlewareResponseInit): NextResponse {
    const headers = new Headers(init?.headers);
    headers.set(REWRITE, String(url));
    const response = new NextResponse(null, { ...init, headers });
    if (init?.request?.headers) setRequestOverrides(response, init.request.headers);
    return response;
  }
}

// RSC creates the response, while the request pipeline or page check may run
// in SSR/Nitro. Share by response identity within the server, never by reading
// a wire header (including x-middleware-override-headers).
const requestOverrides = Symbol.for("next-to-start.request-header-overrides");
const shared = globalThis as typeof globalThis & { [requestOverrides]?: WeakMap<Response, Headers> };
export const nextRequestHeaders = shared[requestOverrides] ??= new WeakMap<Response, Headers>();

function setRequestOverrides(response: Response, input: Headers): void {
  const headers = new Headers(input);
  nextRequestHeaders.set(response, headers);
  // Exposed to Next-style middleware tests; runNextPipeline removes internal
  // middleware headers before returning the browser response.
  response.headers.set("x-middleware-override-headers", [...headers.keys()].join(","));
}

export function isNextResponseNext(response: Response): boolean {
  return response.headers.get(NEXT) === "1";
}

export function rewriteOf(response: Response): string | null {
  return response.headers.get(REWRITE);
}

/**
 * Runs `task` after the response, like Next.js's after(): errors are logged, never thrown. While it
 * runs it is in the set exit-on-signal.ts waits on, so a shutdown lets it finish, as next start does.
 */
export function after(task: Promise<unknown> | (() => unknown)): void {
  const context = connectionContext();
  const run = typeof task === "function"
    ? context ? context.run(undefined, () => Promise.resolve().then(task)) : Promise.resolve().then(task)
    : task;
  const pending = Promise.resolve(run).catch((error: unknown) => console.error("after() task failed", error));
  const store = globalThis as typeof globalThis & { __nextToStartAfterWork?: Set<Promise<unknown>> };
  const work = (store.__nextToStartAfterWork ??= new Set());
  work.add(pending);
  void pending.finally(() => work.delete(pending));
}

/** The event proxy.ts gets beside the request: waitUntil runs a task after the response, like after(). */
export class NextFetchEvent {
  readonly sourcePage: string;
  constructor(request: Request) {
    this.sourcePage = new URL(request.url).pathname;
  }
  waitUntil(task: Promise<unknown>): void {
    after(task);
  }
}

export function userAgent(request: { headers: Headers }) {
  const ua = request.headers.get("user-agent") ?? "";
  return { ua, isBot: /bot|crawler|spider|crawling/i.test(ua) };
}
