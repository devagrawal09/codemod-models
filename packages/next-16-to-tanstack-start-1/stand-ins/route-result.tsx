import { redirect, useRouter } from "@tanstack/react-router";
import { useMemo, type ReactNode } from "react";
import { NavigationError } from "./client-navigation";
import DefaultNotFound from "./default-not-found";
import type { RouteTerminal } from "./route-work";

export const ROUTE_FAILURE_MESSAGE = "Something went wrong";

export function publicRouteError(digest: string): Error & { digest: string } {
  return Object.assign(new Error(ROUTE_FAILURE_MESSAGE), { digest });
}

/** The enclosing layout owns the explicit Suspense fallback on the server. */
export function BlockedMetadata({ digest, children }: { digest: string; children: ReactNode }) {
  if (useRouter().isServer) throw publicRouteError(digest);
  return children;
}

export function DeferredRouteResult({
  failure, error, missing,
}: {
  failure: RouteTerminal;
  error: (digest: string) => ReactNode;
  missing?: ReactNode;
}) {
  if (failure.kind === "redirect") return <DeferredRedirect {...failure} />;
  if (failure.kind === "not-found") return <><meta name="robots" content="noindex" />{missing ?? <DefaultNotFound />}</>;
  return error(failure.digest);
}

function DeferredRedirect({ href, to, params }: Extract<RouteTerminal, { kind: "redirect" }>) {
  const router = useRouter();
  // The server resolved the Next call to href or to + params. Its route key
  // is dynamic here, so defer validation/interpolation to the live router.
  const result = useMemo(() => {
    const options = { ...(href === undefined ? {} : { href }), ...(to === undefined ? {} : { to }), ...(params ? { params: () => params } : {}), replace: true } as unknown as Parameters<typeof redirect>[0];
    return router.resolveRedirect(redirect(options));
  }, [href, to, params, router]);
  const location = result.headers.get("Location");
  const content = `0;url=${location}`;
  // Once the HTML shell has gone out, only a meta refresh can redirect a
  // direct document request without JavaScript. Let that tag act alone.
  if (router.isServer) return location ? <meta data-next-to-start-deferred-redirect="" httpEquiv="refresh" content={content} /> : null;
  const fromDocument = Array.from(document.querySelectorAll<HTMLMetaElement>("meta[data-next-to-start-deferred-redirect]"))
    .some(meta => meta.content === content);
  // A client navigation to the intermediate route has already spent a
  // history entry. Replace it, and don't emit a tag that reloads the document.
  return location && !fromDocument ? <NavigationError error={result} /> : null;
}
