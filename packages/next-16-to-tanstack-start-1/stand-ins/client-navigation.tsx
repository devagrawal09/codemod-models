import { ErrorComponent, isNotFound, isRedirect, useRouter, type AnyRedirect, type AnyRouter } from "@tanstack/react-router";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";

const redirectLimit = 20;
type Location = AnyRouter["state"]["location"];
interface RedirectChain {
  count: number;
  pending: number;
  redirecting?: string;
}
const locationKey = (location: Location) => location.state.__TSR_key ?? location.href;
const chains = new WeakMap<AnyRouter, RedirectChain>();

function redirectChain(router: AnyRouter) {
  const previous = chains.get(router);
  if (previous) return previous;
  const chain: RedirectChain = { count: 0, pending: 0 };
  chains.set(router, chain);
  router.subscribe("onBeforeNavigate", () => {
    // A Link, Back or imperative navigation can start another chain.
    if (!chain.pending) chain.count = 0;
  });
  router.subscribe("onRendered", ({ toLocation }) => {
    const key = locationKey(toLocation);
    // The redirect boundary marks its committed location in a layout effect,
    // before its passive effect navigates. A rendered destination without
    // that mark settled normally: the next user-triggered redirect is new.
    queueMicrotask(() => {
      if (locationKey(router.state.location) === key && chain.redirecting !== key) {
        chain.count = 0;
        chain.redirecting = undefined;
      }
    });
  });
  return chain;
}

const redirectLoopError = new Error("Too many redirects during render");

/** Router handles redirects from loaders, but not redirects thrown during React render. */
export function NavigationError({ error, fallback }: { error: unknown; fallback?: ReactNode }) {
  if (isRedirect(error)) return <RenderRedirect error={error} fallback={fallback} />;
  // The Match boundary rethrows this to its enclosing not-found boundary.
  if (isNotFound(error)) return null;
  return fallback ?? <ErrorComponent error={error} />;
}

function RenderRedirect({ error, fallback }: { error: AnyRedirect; fallback?: ReactNode }) {
  const router = useRouter();
  const pending = useRef<unknown>(null);
  const [failure, setFailure] = useState<Error>();
  const { options } = router.resolveRedirect(error);
  const key = locationKey(router.state.location);
  useLayoutEffect(() => {
    redirectChain(router).redirecting = key;
  }, [key, router]);
  useEffect(() => {
    if (pending.current === error) return;
    pending.current = error;
    const chain = redirectChain(router);
    if (chain.count >= redirectLimit) {
      setFailure(redirectLoopError);
      return;
    }
    chain.count++;
    chain.pending++;
    void router.navigate({ ...options, replace: options.replace ?? true })
      .catch(reason => setFailure(reason instanceof Error ? reason : new Error("Render redirect failed")))
      .finally(() => { chain.pending--; });
  }, [error, options, router]);
  if (failure === redirectLoopError) return <><p role="alert">{redirectLoopError.message}</p>{fallback}</>;
  return failure ? fallback ?? <ErrorComponent error={failure} /> : null;
}
