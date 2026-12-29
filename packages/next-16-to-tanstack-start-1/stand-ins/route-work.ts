// Run npm run test:built after changing this file: source tests cannot see when
// a production response commits status or what the two renderers stream.
import { isNotFound, isRedirect, type NotFoundError } from "@tanstack/react-router";
import { getRequestHeader } from "@tanstack/react-start/server";
import { cloneElement, isValidElement, Suspense, type ReactNode } from "react";
import { flightRedirectTarget, restoreFlightControl } from "./flight-control";
import { checkFlightRows } from "./flight-rows";
import { defaultPageRedirectType } from "./page-redirect-headers";

export const ROUTE_FAILURE_MESSAGE = "Something went wrong";

export type RouteFailure = { kind: "error"; digest: string };
export type RouteTerminal = RouteFailure | { kind: "not-found" } | {
  kind: "redirect"; href?: string | undefined; to?: string | undefined; params?: Record<string, string> | undefined;
};
type Result<T, Failure = RouteTerminal> = { ok: true; value: T } | { ok: false; failure: Failure };
/** `head`: the page's head, computed apart from the render that failed (see headForNotFound). */
type Recovered<T, Head> = { ok: true; value: T } | { ok: false; failure: RouteTerminal; head?: Awaited<Head> };

function failure(error: unknown): RouteFailure {
  const digest = globalThis.crypto.randomUUID();
  console.error(`[next-to-start] route failure ${digest}`, error);
  return { kind: "error", digest };
}

export function publicRouteError(digest: string): Error & { digest: string } {
  return Object.assign(new Error(ROUTE_FAILURE_MESSAGE), { digest });
}

/**
 * A page's head for its own 404. Next.js resolves a page's metadata apart from its render, so a page
 * that calls notFound() still shows its title and tags; here the loader that would return the head
 * has thrown. `head` computes it again (undefined when the metadata fails or calls notFound() itself:
 * that 404 has the layouts' head, as on Next.js), and routeHead() (metadata.ts) reads it from the error.
 */
export async function headForNotFound<Head = unknown>(head: (() => Head) | undefined): Promise<Awaited<Head> | undefined> {
  if (!head) return undefined;
  try {
    return await head();
  } catch {
    return undefined;
  }
}

async function keepHead(error: NotFoundError, head: (() => unknown) | undefined): Promise<void> {
  const kept = await headForNotFound(head);
  if (kept === undefined) return;
  const data: unknown = error.data;
  error.data = { ...(typeof data === "object" && data !== null ? data : {}), notFoundPageHead: kept };
}

/** Uncommitted work still fails the router's loader and sets the HTTP status. */
export async function blockingRouteWork<T>(
  work: () => Promise<T>,
  notFoundTarget?: NotFoundError["routeId"],
  notFoundHead?: () => unknown,
): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (isRedirect(error)) { defaultPageRedirectType(error.headers, error.status); throw error; }
    if (isNotFound(error)) {
      if (notFoundTarget !== undefined) error.routeId ??= notFoundTarget;
      await keepHead(error, notFoundHead);
      throw error;
    }
    throw publicRouteError(failure(error).digest);
  }
}

/**
 * The <html>/<body> attributes a document layout computes, run in its route's beforeLoad. A redirect() there is the
 * navigation's, as in the layout. A notFound() gives no attributes: the layout's own render throws it again in the
 * loader, where the router answers it with the 404 (thrown from the root's beforeLoad it was a 500).
 */
export async function documentAttributesWork<T>(work: () => Promise<T>): Promise<T | null> {
  try {
    return await work();
  } catch (error) {
    if (isNotFound(error)) return null;
    if (isRedirect(error)) { defaultPageRedirectType(error.headers, error.status); throw error; }
    throw publicRouteError(failure(error).digest);
  }
}

// Start 1.170.0 shares these symbols between its Flight renderer, SSR
// decoder and serialization adapter. Reuse the original proxy and stream
// so CSS collection, client references and hydration keep their normal path.
const FLIGHT_TREE = Symbol.for("tanstack.rsc.getTree");
const FLIGHT_STREAM = Symbol.for("tanstack.rsc.stream");
const REACT_LAZY = Symbol.for("react.lazy");

function isThenable(value: unknown): value is PromiseLike<unknown> {
  return value !== null && (typeof value === "object" || typeof value === "function") &&
    typeof (value as { then?: unknown }).then === "function";
}

/** A server-function call gets a stream handle before Flight invokes the layout. Wait for the
 * layout itself (not its children) so a helper's redirect/notFound fails the loader rather than
 * caching a failed stream as a successful layout. Keep the call inside Flight for slots and cache. */
export async function createCompositeComponentWithGuard<Props, T>(
  layout: (props: Props) => ReactNode,
  create: (render: (props: Props) => Promise<ReactNode>) => Promise<T>,
): Promise<T> {
  let finish!: () => void;
  const ready = new Promise<void>(resolve => { finish = resolve; });
  let control: unknown;
  const result = await create(async props => {
    try {
      return await layout(props);
    } catch (error) {
      if (!isRedirect(error) && !isNotFound(error)) throw error;
      control = error;
      return null;
    } finally {
      finish();
    }
  });
  await ready;
  if (control) throw control;
  return result;
}

/** Finish Flight work that can fail the HTML shell before leaving the loader.
 * A Flight stream can close normally with encoded errors, so draining bytes
 * alone isn't enough: unwrap its unshielded lazy children as well. */
export async function finishBlockingFlight<T>(render: () => Promise<T>): Promise<T> {
  try {
    return await finishFlight(await render());
  } catch (error) {
    throw restoreFlightControl(error);
  }
}

async function finishFlight<T>(rendered: T): Promise<T> {
  const flight = rendered as {
    [FLIGHT_TREE]?: () => unknown;
    [FLIGHT_STREAM]?: { createReplayStream(): ReadableStream<Uint8Array> };
  } | null | undefined;
  // A server-function fetch during client navigation has no SSR tree and
  // no initial HTML status to set.
  if (!flight?.[FLIGHT_TREE]) return rendered;
  const seen = new Set<object>();
  let hasSuspense = false;
  async function visit(node: unknown): Promise<void> {
    if (!node || typeof node !== "object" || seen.has(node)) return;
    seen.add(node);
    if (Array.isArray(node)) {
      await Promise.all(node.map(visit));
    } else if (isThenable(node)) {
      await visit(await node);
    } else if (isValidElement(node)) {
      if (node.type === Suspense) {
        hasSuspense = true;
        // A Suspense boundary shields its primary content, not its fallback.
        await visit((node.props as { fallback?: unknown }).fallback);
        return;
      }
      await visit(node.props);
    } else if ((node as { $$typeof?: symbol }).$$typeof === REACT_LAZY) {
      const lazy = node as { _init(payload: unknown): unknown; _payload: unknown };
      let child: unknown;
      for (;;) {
        try {
          child = lazy._init(lazy._payload);
          break;
        } catch (error) {
          if (!isThenable(error)) throw error;
          await error;
        }
      }
      await visit(child);
    } else if (node instanceof Map) {
      await Promise.all([...node].map(visit));
    } else if (node instanceof Set) {
      await Promise.all([...node].map(visit));
    } else if (Object.getPrototypeOf(node) === Object.prototype || Object.getPrototypeOf(node) === null) {
      await Promise.all(Object.values(node).map(visit));
    }
  }
  await visit(flight[FLIGHT_TREE]());
  if (!hasSuspense && flight[FLIGHT_STREAM]) await checkFlightRows(flight[FLIGHT_STREAM].createReplayStream());
  return rendered;
}

/** After the shell, send a renderable outcome, not a rejected Await promise. */
export async function recoverRouteWork<T, Head = undefined>(
  work: () => Promise<T>,
  deferred: boolean,
  notFoundTarget?: NotFoundError["routeId"],
  notFoundHead?: () => Head,
): Promise<Recovered<T, Head>> {
  // A page that fails, or ends in notFound() after its loading UI was sent, keeps its own title and tags on
  // Next.js, which resolves metadata apart from the render. The route's `head` reads it from the result.
  const withHead = async (terminal: RouteTerminal): Promise<Recovered<T, Head>> => {
    const head = await headForNotFound(notFoundHead);
    return head === undefined ? { ok: false, failure: terminal } : { ok: false, failure: terminal, head };
  };
  try {
    return { ok: true, value: await work() };
  } catch (error) {
    if (isRedirect(error)) {
      if (!deferred) { defaultPageRedirectType(error.headers, error.status); throw error; }
      const { href, to, params } = flightRedirectTarget(error.options);
      return { ok: false, failure: { kind: "redirect", href: error.headers.get("Location") ?? href, to, params } };
    }
    if (isNotFound(error)) {
      if (!deferred) {
        if (notFoundTarget !== undefined) error.routeId ??= notFoundTarget;
        await keepHead(error, notFoundHead);
        throw error;
      }
      return withHead({ kind: "not-found" });
    }
    return withHead(failure(error));
  }
}

// Next 16's HTML-limited agents block on metadata, unlike JS-capable browsers
// (including Googlebot). This deliberately isn't Start's broader SSR bot test.
// Pattern from Next.js 16.2.0, src/shared/lib/router/utils/html-bots.ts.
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
const HTML_LIMITED_BOTS = /[\w-]+-Google|Google-[\w-]+|Chrome-Lighthouse|Slurp|DuckDuckBot|baiduspider|yandex|sogou|bitlybot|tumblr|vkShare|quora link preview|redditbot|ia_archiver|Bingbot|BingPreview|applebot|facebookexternalhit|facebookcatalog|Twitterbot|LinkedInBot|Slackbot|Discordbot|WhatsApp|SkypeUriPreview|Yeti|googleweblight/i;

/** Metadata has an independent streamed boundary in Next for browser requests. */
export async function readRouteMetadata<T>(
  work: () => Promise<T>,
  pending: boolean,
): Promise<Result<T, RouteFailure & { blocked: boolean }>> {
  try {
    return { ok: true, value: await work() };
  } catch (error) {
    if (isRedirect(error) || isNotFound(error)) throw error;
    const blocked = HTML_LIMITED_BOTS.test(getRequestHeader("user-agent") ?? "");
    if (blocked && !pending) throw error;
    return { ok: false, failure: { ...failure(error), blocked } };
  }
}

/** For blocked metadata, render a proven local outlet Suspense's fallback,
 * without re-running the layout or using the failing normal outlet. */
export function metadataOutletFallback(node: ReactNode, outlet: ReactNode): ReactNode {
  // The input is already a ReactNode; native TypeScript can narrow the array
  // branch through ReactNode's Iterable member to unknown[].
  if (Array.isArray(node)) return (node as ReactNode[]).map((child) => metadataOutletFallback(child, outlet));
  if (!isValidElement(node)) return node;
  const { children, fallback } = node.props as { children?: ReactNode; fallback?: ReactNode };
  if (node.type === Suspense && containsOutlet(children, outlet)) return fallback;
  if (children === outlet) return cloneElement(node, {}, null);
  if (children !== undefined) return cloneElement(node, {}, metadataOutletFallback(children, outlet));
  return node;
}

function containsOutlet(node: ReactNode, outlet: ReactNode): boolean {
  if (node === outlet) return outlet !== null && outlet !== undefined;
  if (Array.isArray(node)) return (node as ReactNode[]).some((child) => containsOutlet(child, outlet));
  return isValidElement(node) && typeof node.type === "string" &&
    containsOutlet((node.props as { children?: ReactNode }).children, outlet);
}
