import { ErrorComponent, isNotFound, isRedirect, useRouter, type AnyRedirect, type AnyRouter } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { restoreFlightControl } from "./flight-control";

const redirectLimit = 20;
interface RedirectChain {
  count: number;
  pending: number;
  input: number;
}
const chains = new WeakMap<AnyRouter, RedirectChain>();
let input = 0;
let watchingInput = false;

function noteInput(event: Event) {
  if (event.isTrusted) input++;
}

function redirectChain(router: AnyRouter) {
  const previous = chains.get(router);
  if (previous) return previous;
  if (!watchingInput) {
    watchingInput = true;
    for (const type of ["click", "keydown", "submit", "popstate"]) {
      window.addEventListener(type, noteInput, { capture: true });
    }
  }
  const chain: RedirectChain = { count: 0, pending: 0, input };
  chains.set(router, chain);
  router.subscribe("onBeforeNavigate", () => {
    // A navigation not started by a render redirect can start another chain.
    if (!chain.pending) chain.count = 0;
  });
  return chain;
}

const redirectLoopError = new Error("Too many redirects during render");

/** Router handles redirects from loaders, but not redirects thrown during React render. */
export function NavigationError({ error, fallback }: { error: unknown; fallback?: ReactNode }) {
  // A server-function Flight stream carries a layout redirect as a digest, not a thrown Response.
  const control = useMemo(() => restoreFlightControl(error), [error]);
  if (isRedirect(control)) return <RenderRedirect error={control} fallback={fallback} />;
  // The Match boundary rethrows this to its enclosing not-found boundary.
  if (isNotFound(error)) return null;
  return fallback ?? <ErrorComponent error={error} />;
}

function RenderRedirect({ error, fallback }: { error: AnyRedirect; fallback?: ReactNode }) {
  const router = useRouter();
  const pending = useRef<unknown>(null);
  const [failure, setFailure] = useState<Error>();
  const { options } = router.resolveRedirect(error);
  useEffect(() => {
    if (pending.current === error) return;
    pending.current = error;
    const chain = redirectChain(router);
    // A committed frame is not user intent: effects can redirect after every
    // commit. Only fresh input/history traversal can break that chain.
    if (chain.input !== input) {
      chain.input = input;
      chain.count = 0;
    }
    // A refused redirect fails as a navigation does, from a promise: an effect that sets state as it runs
    // is one more render in the same commit, which React's lint rules reject (react-hooks/set-state-in-effect).
    const refused = chain.count >= redirectLimit;
    if (!refused) {
      chain.count++;
      chain.pending++;
    }
    void (refused
      ? Promise.reject(redirectLoopError)
      : router.navigate({ ...options, replace: options.replace ?? true }).finally(() => { chain.pending--; }))
      .catch((reason: unknown) => setFailure(reason instanceof Error ? reason : new Error("Render redirect failed")));
  }, [error, options, router]);
  if (failure === redirectLoopError) return <><p role="alert">{redirectLoopError.message}</p>{fallback}</>;
  return failure ? fallback ?? <ErrorComponent error={failure} /> : null;
}
