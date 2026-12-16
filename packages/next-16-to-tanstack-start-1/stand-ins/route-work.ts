import { isNotFound, isRedirect } from "@tanstack/react-router";
import { getRequestHeader } from "@tanstack/react-start/server";
import { cloneElement, isValidElement, Suspense, type ReactNode } from "react";

export const ROUTE_FAILURE_MESSAGE = "Something went wrong";

export type RouteFailure = { kind: "error"; digest: string };
export type RouteTerminal = RouteFailure | { kind: "not-found" } | {
  kind: "redirect"; href?: string; to?: string; params?: Record<string, string>;
};
type Result<T, Failure = RouteTerminal> = { ok: true; value: T } | { ok: false; failure: Failure };

function failure(error: unknown): RouteFailure {
  const digest = globalThis.crypto.randomUUID();
  console.error(`[next-to-start] route failure ${digest}`, error);
  return { kind: "error", digest };
}

export function publicRouteError(digest: string): Error & { digest: string } {
  return Object.assign(new Error(ROUTE_FAILURE_MESSAGE), { digest });
}

/** Uncommitted work still fails the router's loader and sets the HTTP status. */
export async function blockingRouteWork<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (isRedirect(error) || isNotFound(error)) throw error;
    throw publicRouteError(failure(error).digest);
  }
}

/** After the shell, send a renderable outcome, not a rejected Await promise. */
export async function recoverRouteWork<T>(work: () => Promise<T>, deferred: boolean): Promise<Result<T>> {
  try {
    return { ok: true, value: await work() };
  } catch (error) {
    if (isRedirect(error)) {
      if (!deferred) throw error;
      const { href, to, params: raw } = error.options as { href?: string; to?: string; params?: unknown };
      const params = raw && typeof raw === "object"
        ? Object.fromEntries(Object.entries(raw).filter((entry): entry is [string, string] => typeof entry[1] === "string"))
        : undefined;
      return { ok: false, failure: { kind: "redirect", href: error.headers.get("Location") ?? href, to, params } };
    }
    if (isNotFound(error)) {
      if (!deferred) throw error;
      return { ok: false, failure: { kind: "not-found" } };
    }
    return { ok: false, failure: failure(error) };
  }
}

// Next 16's HTML-limited agents block on metadata, unlike JS-capable browsers
// (including Googlebot). This deliberately isn't Start's broader SSR bot test.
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
