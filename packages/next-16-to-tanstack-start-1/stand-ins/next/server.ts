// next/server for app code. Nitro and native config tools import server-core directly:
// Start's server entry also pulls in the app router and must not enter their graph.
import type { CookieWriteStore } from "./cookie-writes";

// eslint-disable-next-line @typescript-eslint/ban-ts-comment -- Native Node needs the extension.
// @ts-ignore The app's tsconfig may disallow TypeScript import extensions.
export * from "./server-core.ts";

/** Next route handlers return a Response unless they throw a control-flow signal. */
export async function appRouteResponse(run: () => unknown): Promise<Response> {
  let value: unknown;
  try {
    value = await run();
  } catch (error) {
    // Unlike a page loader, an HTTP handler has no router boundary to render.
    // Next's zero-argument notFound() produces an empty response here. Don't
    // consume a Response, a redirect or a richer signal carrying headers.
    if (error && typeof error === "object" && !(error instanceof Response) &&
        Reflect.ownKeys(error).length === 1 && Object.hasOwn(error, "isNotFound") &&
        (await import("@tanstack/react-router")).isNotFound(error))
      return new Response(null, { status: 404 });
    throw error;
  }
  if (!(value instanceof Response))
    throw new TypeError("A route handler must return a Response");
  const lines = value.headers.getSetCookie();
  if (lines.length) {
    // Share the shim's per-request names across RSC and SSR. Pass the store
    // directly: native Node loads connection without a bundler's resolver.
    const shared = globalThis as typeof globalThis & CookieWriteStore;
    const writes = shared.__nextToStartCookieWrites ??= new WeakMap<Request, Set<string>>();
    (await serverHelpers()).finishRouteCookies(lines, writes);
  }
  return value;
}

/** Load Start's server-only helper on first use, not when Node tools import next/server. */
export async function connection(): Promise<void> {
  return (await serverHelpers()).connection();
}

async function serverHelpers() {
  // eslint-disable-next-line @typescript-eslint/ban-ts-comment -- Native Node needs the extension.
  // @ts-ignore The app's tsconfig may disallow TypeScript import extensions.
  return await import("./connection.ts");
}
