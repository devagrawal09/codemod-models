import { isNotFound, isRedirect } from "@tanstack/react-router";
import {
  createSsrStreamResponse,
  defineHandlerCallback,
  getSsrStatus,
  transformReadableStreamWithRouter,
  waitForRequest,
} from "@tanstack/react-router/ssr/server";
import { StartServer } from "@tanstack/react-start/server";
import { isbot } from "isbot";
import { createElement } from "react";
import ReactDOMServer from "react-dom/server";
import { defaultPageRedirectType } from "./page-redirect-headers";

type Terminal = { status: 404 } | { status: 307 | 308; location: string; contentType?: string };
const DYNAMIC_PAGE_CACHE_CONTROL = "private, no-cache, no-store, max-age=0, must-revalidate";

/** Only handle terminal navigation in the HTML renderer. This doesn't change
 * Flight recovery or ordinary React render errors. */
export const streamWithNavigation = defineHandlerCallback(async ({ request, router, responseHeaders }) => {
  // This callback serves live HTML, not route handlers, Flight requests or public
  // files. An originally static Next page is also live unless the new app prerenders it.
  if (!responseHeaders.has("Cache-Control")) responseHeaders.set("Cache-Control", DYNAMIC_PAGE_CACHE_CONTROL);
  const rendering = new AbortController();
  const signal = AbortSignal.any([request.signal, rendering.signal]);
  let terminal: Terminal | undefined;
  const redirectResponse = () => {
    if (!terminal || terminal.status === 404) return;
    const headers = new Headers(responseHeaders);
    headers.set("Location", terminal.location);
    defaultPageRedirectType(headers, terminal.status, terminal.contentType);
    return new Response(null, { status: terminal.status, headers });
  };

  try {
    signal.throwIfAborted();
    // Keep Start's renderer when it has Web Streams. Older React 19 Node
    // entries only export the pipeable API; their edge entry has this API.
    const render = ReactDOMServer.renderToReadableStream ??
      (await import("react-dom/server.edge")).renderToReadableStream;
    const html = await render(createElement(StartServer, { router }), {
      signal,
      ...(router.options.ssr?.nonce === undefined ? {} : { nonce: router.options.ssr.nonce }),
      progressiveChunkSize: Number.POSITIVE_INFINITY,
      onError(error, info) {
        if (signal.aborted) return;
        if (isNotFound(error)) {
          terminal ??= { status: 404 };
          return;
        }
        if (isRedirect(error) && (error.status === 307 || error.status === 308)) {
          try {
            const location = router.resolveRedirect(error).headers.get("Location");
            if (location) {
              const contentType = error.headers.get("content-type");
              terminal ??= { status: error.status, location, ...(contentType === null ? {} : { contentType }) };
              return;
            }
          } catch (invalid) {
            console.error("Invalid redirect during HTML rendering:", invalid);
            return;
          }
        }
        console.error("Error in renderToReadableStream:", error, info);
      },
    });
    let redirect = redirectResponse();
    // Match Start's existing bot policy, unless we already know we're redirecting.
    // Browsers must not wait for the portions of the page behind Suspense.
    if (!redirect && isbot(request.headers.get("User-Agent"))) {
      await waitForRequest(html.allReady, signal);
      redirect = redirectResponse();
    }
    if (redirect) {
      rendering.abort();
      void html.cancel().catch(() => {});
      router.serverSsr?.cleanup();
      return redirect;
    }
    const status = terminal?.status ?? getSsrStatus(router);
    if (terminal?.status === 404) responseHeaders.append("X-Robots-Tag", "noindex");
    const stream = transformReadableStreamWithRouter(router, html, {
      rendererSafePoint: "script-close",
      signal: request.signal,
      onAbort: (reason) => rendering.abort(reason),
    });
    // Mark up the finished HTML after Router has merged its hydration data.
    // Keep only the closing tag's worth of bytes, not the shell.
    const body = stream.pipeThrough(navigationMeta(() => terminal));
    return createSsrStreamResponse(router, new Response(body, { status, headers: responseHeaders }));
  } catch (error) {
    rendering.abort();
    router.serverSsr?.cleanup();
    if (!request.signal.aborted) {
      const redirect = redirectResponse();
      if (redirect) return redirect;
    }
    throw error;
  }
});

const documentClose = "</body></html>";
const encoder = new TextEncoder();
const escaped: Record<string, string> = { "&": "&amp;", '"': "&quot;", "<": "&lt;", ">": "&gt;" };
const escapeAttribute = (value: string) => value.replace(/[&"<>]/g, char => escaped[char] ?? char);

function navigationMeta(getTerminal: () => Terminal | undefined) {
  let tail: Uint8Array = new Uint8Array(0);
  return new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      const emit = tail.length + chunk.length - documentClose.length;
      if (emit <= 0) {
        const bytes = new Uint8Array(tail.length + chunk.length);
        bytes.set(tail);
        bytes.set(chunk, tail.length);
        tail = bytes;
      } else if (emit < tail.length) {
        controller.enqueue(tail.subarray(0, emit));
        const bytes = new Uint8Array(documentClose.length);
        bytes.set(tail.subarray(emit));
        bytes.set(chunk, tail.length - emit);
        tail = bytes;
      } else {
        if (tail.length) controller.enqueue(tail);
        if (emit > tail.length) controller.enqueue(chunk.subarray(0, emit - tail.length));
        tail = chunk.slice(emit - tail.length);
      }
    },
    flush(controller) {
      const terminal = getTerminal();
      const tag = terminal?.status === 404 ? '<meta name="robots" content="noindex"/>' :
        terminal ? `<meta http-equiv="refresh" content="${terminal.status === 307 ? 1 : 0};url=${escapeAttribute(terminal.location)}"/>` : "";
      if (tag && new TextDecoder().decode(tail) === documentClose) controller.enqueue(encoder.encode(tag));
      controller.enqueue(tail);
    },
  });
}
