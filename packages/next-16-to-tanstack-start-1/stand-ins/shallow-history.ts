import { createBrowserHistory, type AnyRouter, type HistoryLocation, type RouterHistory } from "@tanstack/react-router";

const marker = "__nextToStartShallow";
type ShallowEntry = { document: string; anchor: string };
type State = HistoryLocation["state"] & { [marker]?: ShallowEntry };
const installed = Symbol.for("next-to-start.shallow-history");
type BrowserWindow = Window & { [installed]?: ReturnType<typeof install> };
// These are history identifiers, not secrets. Also work on non-HTTPS LAN hosts.
const keyOf = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

/** The public URL of the tree a shallow entry belongs to, not the address it displays. */
export function shallowPageAnchor(router: AnyRouter | undefined): string | undefined {
  return typeof window === "undefined" ? undefined : (window as BrowserWindow)[installed]?.anchor(router);
}

/** Next's refresh loads the visible URL; TanStack's invalidate reloads the mounted tree. */
export function refreshVisiblePage(router: AnyRouter) {
  const browser = typeof window === "undefined" ? undefined : (window as BrowserWindow)[installed];
  return browser?.anchor(router) ? browser.refresh(router) : router.invalidate();
}

/**
 * The native History API can change the URL without asking the App Router to render it. TanStack's
 * browser history otherwise treats those calls as normal navigations. Keep its history implementation
 * (indices, blockers and scroll keys), but distinguish external calls from its own writes.
 */
export function shallowBrowserHistory() {
  const win = window as BrowserWindow;
  return (win[installed] ??= install(win));
}

function install(win: Window) {
  const token = keyOf();
  const browser = win.history;
  const originals = { push: browser.pushState, replace: browser.replaceState };
  // Keep the actual native methods on the window's installation as well as the history instance,
  // so a second getRouter() or a reevaluated module cannot wrap either layer again.
  const underlying = createBrowserHistory({ window: win });
  let router: AnyRouter | undefined;
  let disconnect: (() => void) | undefined;
  let nativeCall = false;
  let currentIsShallow = false;
  let skipped: HistoryLocation | undefined;
  let restored: HistoryLocation | undefined;
  const shallow = (state: State | null) => state?.[marker]?.document === token ? state[marker] : undefined;
  const hrefWithoutHash = (href: string) => href.split("#", 1)[0];
  const anchoredAt = (location: HistoryLocation, href: string): HistoryLocation => {
    // HistoryLocation is still a browser URL here. Keep basePath/rewrite prefixes intact:
    // Router's own parseLocation applies its input rewrite to this public path.
    const url = new URL(href, win.location.origin);
    return { ...location, href, pathname: url.pathname, search: url.search, hash: url.hash };
  };

  function publishUrl() {
    if (!router) return;
    router.updateLatestLocation();
    router.stores.location.set(router.latestLocation);
  }

  underlying.subscribe(({ location, action }) => {
    skipped = undefined;
    restored = undefined;
    if (!router) return;
    const entry = shallow(location.state);
    const rendered = router.state.resolvedLocation?.publicHref;
    const traversal = action.type === "BACK" || action.type === "FORWARD" || action.type === "GO";
    const fromShallow = currentIsShallow;
    currentIsShallow = Boolean(entry);
    const hashOnly = fromShallow && !entry && location.href !== router.latestLocation.publicHref &&
      hrefWithoutHash(location.href) === hrefWithoutHash(router.latestLocation.publicHref) &&
      hrefWithoutHash(location.href) === hrefWithoutHash(rendered ?? "");
    // Native updates (and traversal between entries using the same tree) publish just the URL.
    if (nativeCall || (traversal && (entry || fromShallow) && (entry?.anchor ?? location.href) === rendered) || hashOnly) {
      skipped = location;
      publishUrl();
      // A real navigate() changing only this hash still needs its commit promise settled.
      if (hashOnly && !traversal) {
        router._commitPromise?.resolve();
        router._commitPromise = undefined;
      }
    } else if (traversal && entry) {
      // A real navigation has happened since this shallow entry. Restore its original tree, not the
      // address bar's path. The normal load still uses the original URL and route checks.
      restored = anchoredAt(location, entry.anchor);
    }
  });

  // TanStack's flush calls the patched window methods with _ignoreSubscribers enabled.
  const wrap = (push: boolean, original: History["pushState"]): History["pushState"] => (data: unknown, unused: string, url?: string | URL | null) => {
    if (underlying._ignoreSubscribers || !router) return original.call(browser, data, unused, url);
    underlying.flush();
    const here = underlying.location;
    const anchor = shallow(browser.state)?.anchor ?? router.state.resolvedLocation?.publicHref ?? here.href;
    const key = keyOf();
    const state: State = {
      ...(typeof data === "object" && data !== null ? data : {}),
      __TSR_index: here.state.__TSR_index + (push ? 1 : 0),
      __TSR_key: key,
      key,
      [marker]: { document: token, anchor },
    };
    nativeCall = true;
    try {
      return original.call(browser, state, unused, url);
    } finally {
      nativeCall = false;
    }
  };
  browser.pushState = wrap(true, browser.pushState);
  browser.replaceState = wrap(false, browser.replaceState);

  const history: RouterHistory = {
    ...underlying,
    get location() { return restored ?? underlying.location; },
    get length() { return underlying.length; },
    subscribe: listener => underlying.subscribe(event => {
      if (event.location !== skipped) listener(event);
    }),
    push: (href, state, options) => {
      // A real push to the address already shown adopts that entry.
      if (href === underlying.location.href && shallow(browser.state)) underlying.replace(href, state, options);
      else underlying.push(href, state, options);
    },
  };
  return {
    history,
    originals,
    anchor(next: AnyRouter | undefined): string | undefined {
      // latestLocation loses the marker when Router starts a real navigation. Do not substitute
      // the old entry's anchor for its destination just because the browser hasn't flushed yet.
      return next && next === router ? shallow(next.latestLocation.state)?.anchor : undefined;
    },
    refresh(next: AnyRouter) {
      const entry = shallow(next.latestLocation.state);
      if (entry && hrefWithoutHash(entry.anchor) !== hrefWithoutHash(underlying.location.href)) {
        return next.navigate({ href: underlying.location.href, replace: true });
      }
      // Refresh at a fragment keeps the same layouts mounted, as the page-only reload did before.
      const page = next.state.matches.at(-1)?.id;
      return next.invalidate({ filter: match => match.id === page });
    },
    connect(next: AnyRouter) {
      if (router === next) return;
      disconnect?.();
      router = next;
      const invalidate = next.invalidate;
      next.invalidate = options => {
        const entry = router === next ? shallow(next.latestLocation.state) : undefined;
        if (!entry) return invalidate(options);
        // The route to invalidate is the one already mounted, not the address shown in the bar.
        const anchor = restored = anchoredAt(underlying.location, entry.anchor);
        return invalidate({ ...options, sync: true }).finally(() => {
          if (restored === anchor) {
            restored = undefined;
            publishUrl();
          }
        });
      };
      const unsubscribe = next.subscribe("onResolved", ({ toLocation }) => {
        if (restored) {
          restored = undefined;
          publishUrl();
        } else if (toLocation.publicHref === underlying.location.href && shallow(browser.state)) {
          // An explicit refresh can adopt the visible path without another History API call.
          const { [marker]: _entry, ...state } = browser.state as State;
          originals.replace.call(browser, state, "");
          currentIsShallow = false;
        }
      });
      disconnect = () => {
        unsubscribe();
        next.invalidate = invalidate;
      };
    },
  };
}
