import { redirect, useRouter } from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";
import type { RouteTerminal } from "./route-work";

export const ROUTE_FAILURE_MESSAGE = "Something went wrong";

export function publicRouteError(digest: string): Error & { digest: string } {
  return Object.assign(new Error(ROUTE_FAILURE_MESSAGE), { digest });
}

export function DeferredRouteResult({
  failure, error, missing,
}: {
  failure: RouteTerminal;
  error: (digest: string) => ReactNode;
  missing?: ReactNode;
}) {
  if (failure.kind === "redirect") return <DeferredRedirect {...failure} />;
  if (failure.kind === "not-found") return <><meta name="robots" content="noindex" />{missing ?? <p>Not Found</p>}</>;
  return error(failure.digest);
}

function DeferredRedirect({ href, to, params }: Extract<RouteTerminal, { kind: "redirect" }>) {
  const router = useRouter();
  const location = router.resolveRedirect(redirect({ href, to, params: params ? () => params : undefined })).headers.get("Location");
  useEffect(() => { if (location) window.location.replace(location); }, [location]);
  return location ? <meta httpEquiv="refresh" content={`0;url=${location}`} /> : null;
}
