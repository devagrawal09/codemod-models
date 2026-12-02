// next/server for route handlers and the request boundary, on web Request and Response.
// Written by the Next.js to TanStack Start codemod.

export class NextRequest extends Request {
  readonly nextUrl: URL;
  constructor(input: RequestInfo | URL, init?: RequestInit) {
    super(input, init);
    this.nextUrl = new URL(this.url);
  }
  get cookies() {
    const header = this.headers.get("cookie") ?? "";
    const map = new Map(
      header
        .split(";")
        .map((part) => part.trim())
        .filter(Boolean)
        .map((part) => {
          const index = part.indexOf("=");
          return [decodeURIComponent(part.slice(0, index)), decodeURIComponent(part.slice(index + 1))] as const;
        }),
    );
    return {
      get: (name: string) => {
        const value = map.get(name);
        return value === undefined ? undefined : { name, value };
      },
      getAll: () => [...map].map(([name, value]) => ({ name, value })),
      has: (name: string) => map.has(name),
    };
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

const REWRITE = "x-start-rewrite";
const NEXT = "x-start-next";

export class NextResponse<Body = unknown> extends Response {
  declare readonly __body?: Body;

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
  static next(init?: { request?: { headers?: Headers }; headers?: HeadersInit; status?: number }): NextResponse {
    const headers = new Headers(init?.headers);
    headers.set(NEXT, "1");
    const response = new NextResponse(null, { headers, status: init?.status ?? 200 });
    if (init?.request?.headers) nextRequestHeaders.set(response, init.request.headers);
    return response;
  }

  static rewrite(url: string | URL, init?: ResponseInit): NextResponse {
    const headers = new Headers(init?.headers);
    headers.set(REWRITE, String(url));
    return new NextResponse(null, { ...init, headers });
  }
}

/** Request headers a `NextResponse.next({ request: { headers } })` asked to pass on. */
export const nextRequestHeaders = new WeakMap<Response, Headers>();

export function isNextResponseNext(response: Response): boolean {
  return response.headers.get(NEXT) === "1";
}

export function rewriteOf(response: Response): string | null {
  return response.headers.get(REWRITE);
}

/** Runs `task` after the response, like Next.js's after(): errors are logged, never thrown. */
export function after(task: Promise<unknown> | (() => unknown)): void {
  const run = typeof task === "function" ? Promise.resolve().then(task) : task;
  void Promise.resolve(run).catch((error: unknown) => console.error("after() task failed", error));
}

export function userAgent(request: { headers: Headers }) {
  const ua = request.headers.get("user-agent") ?? "";
  return { ua, isBot: /bot|crawler|spider|crawling/i.test(ua) };
}
