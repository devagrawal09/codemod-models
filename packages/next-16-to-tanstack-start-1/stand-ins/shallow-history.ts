import { createBrowserHistory, type AnyRouter, type HistoryLocation, type RouterHistory } from "@tanstack/react-router";

const marker = "__nextToStartShallow";
type ShallowEntry = { document: string; anchor: string };
type State = HistoryLocation["state"] & { [marker]?: ShallowEntry };
// These are history identifiers, not secrets. Also work on non-HTTPS LAN hosts.
const keyOf = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

/**
 * The native History API can change the URL without asking the App Router to render it. TanStack's
 * browser history otherwise treats those calls as normal navigations. Keep its history implementation
 * (indices, blockers and scroll keys), but distinguish external calls from its own writes.
 */
export function shallowBrowserHistory() {
  const token = keyOf();
  const browser = window.history;
  const nativeReplace = browser.replaceState.bind(browser);
  const underlying = createBrowserHistory();
  let router: AnyRouter | undefined;
  let nativeCall = false;
  let currentIsShallow = false;
  let skipped: HistoryLocation | undefined;
  let restored: HistoryLocation | undefined;
  const shallow = (state: State | null) => state?.[marker]?.document === token ? state[marker] : undefined;
  const hrefWithoutHash = (href: string) => href.split("#", 1)[0];
  const anchoredAt = (location: HistoryLocation, href: string): HistoryLocation => {
    const url = new URL(href, window.location.origin);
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
    connect(next: AnyRouter) {
      router = next;
      const invalidate = next.invalidate;
      next.invalidate = options => {
        const entry = shallow(browser.state);
        if (!entry) return invalidate(options);
        if (hrefWithoutHash(entry.anchor) === hrefWithoutHash(underlying.location.href)) {
          // A fragment doesn't change the server route. Refresh the loaded tree in place without
          // treating the fragment as a navigation or losing it from the URL. Keep shared layouts
          // mounted: re-invoking their loaders as page functions can be refused for a child URL.
          const fragment = restored = anchoredAt(underlying.location, entry.anchor);
          const page = next.state.matches.at(-1)?.id;
          return invalidate({ ...options, sync: true, filter: match => match.id === page && (options?.filter?.(match) ?? true) }).finally(() => {
            if (restored === fragment) {
              restored = undefined;
              publishUrl();
            }
          });
        }
        // The current address has no loaded tree of its own yet. Load it as an ordinary navigation
        // without adding an entry, instead of invalidating the old tree's server functions.
        return next.navigate({ href: underlying.location.href, replace: true });
      };
      router.subscribe("onResolved", ({ toLocation }) => {
        if (restored) {
          restored = undefined;
          publishUrl();
        } else if (toLocation.publicHref === underlying.location.href && shallow(browser.state)) {
          // An explicit refresh can adopt the visible path without another History API call.
          const { [marker]: _entry, ...state } = browser.state as State;
          nativeReplace(state, "");
          currentIsShallow = false;
        }
      });
    },
  };
}
