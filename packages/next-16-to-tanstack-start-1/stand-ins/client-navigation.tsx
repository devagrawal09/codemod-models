import { ErrorComponent, isNotFound, isRedirect, useRouter, type AnyRedirect } from "@tanstack/react-router";
import { useEffect, useRef, type ReactNode } from "react";

/** Router handles redirects from loaders, but not redirects thrown during React render. */
export function NavigationError({ error, fallback }: { error: unknown; fallback?: ReactNode }) {
  if (isRedirect(error)) return <RenderRedirect error={error} />;
  // The Match boundary rethrows this to its enclosing not-found boundary.
  if (isNotFound(error)) return null;
  return fallback ?? <ErrorComponent error={error} />;
}

function RenderRedirect({ error }: { error: AnyRedirect }) {
  const router = useRouter();
  const pending = useRef<unknown>(null);
  const { options } = router.resolveRedirect(error);
  useEffect(() => {
    if (pending.current === error) return;
    pending.current = error;
    void router.navigate({ ...options, replace: options.replace ?? true });
  }, [error, options, router]);
  return null;
}
