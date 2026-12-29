import { createBrowserHistory, type AnyRouter, type HistoryLocation, type RouterHistory } from "@tanstack/react-router";

const marker = "__nextToStartShallow";
const appState = "__nextToStartAppHistoryState";
type ShallowEntry = { document: string; anchor: string };
type State = HistoryLocation["state"] & { [marker]?: ShallowEntry; [appState]?: unknown };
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

function install(win: BrowserWindow) {
  const token = keyOf();
  const browser = win.history;
  const originals = { push: browser.pushState, replace: browser.replaceState };
  const previousState = Object.getOwnPropertyDescriptor(browser, "state");
  const readState = previousState?.get ?? Object.getOwnPropertyDescriptor(Object.getPrototypeOf(browser), "state")?.get;
  if (!readState) throw new Error("Cannot read the browser's native history state");
  const rawState = (): State | null => readState.call(browser);
  const popStatePrototype = PopStateEvent.prototype;
  const popStateDescriptor = Object.getOwnPropertyDescriptor(popStatePrototype, "state");
  const readPopState = popStateDescriptor?.get;
  if (!readPopState) throw new Error("Cannot read the browser's native popstate state");
  const appValue = (state: State | null): unknown => state && Object.hasOwn(state, appState) ? state[appState] : state;
  // TanStack reads only the envelope. In particular it must not interpret the app's __tempLocation,
  // keys or index. The real History object still exposes the app's original structured-cloned value.
  const privateHistory = {
    get state() { return rawState(); },
    get length() { return browser.length; },
    pushState: originals.push.bind(browser),
    replaceState: originals.replace.bind(browser),
    back: browser.back.bind(browser),
    forward: browser.forward.bind(browser),
    go: browser.go.bind(browser),
  };
  const underlying = createBrowserHistory({ window: {
    history: privateHistory,
    location: win.location,
    document: win.document,
    addEventListener: win.addEventListener.bind(win),
    removeEventListener: win.removeEventListener.bind(win),
  } });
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

  const unsubscribeHistory = underlying.subscribe(({ location, action }) => {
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

  // Router writes go straight through privateHistory, not through these public callbacks.
  const wrap = (push: boolean, original: History["pushState"]): History["pushState"] => (data: unknown, unused: string, url?: string | URL | null) => {
    if (!router) return original(data, unused, url);
    underlying.flush();
    const here = underlying.location;
    const anchor = shallow(rawState())?.anchor ?? router.state.resolvedLocation?.publicHref ?? here.href;
    const key = keyOf();
    const state: State = {
      [appState]: data,
      __TSR_index: here.state.__TSR_index + (push ? 1 : 0),
      __TSR_key: key,
      key,
      [marker]: { document: token, anchor },
    };
    nativeCall = true;
    try {
      return original(state, unused, url);
    } finally {
      nativeCall = false;
    }
  };
  const restoreBrowser = () => {
    browser.pushState = originals.push;
    browser.replaceState = originals.replace;
    if (previousState) Object.defineProperty(browser, "state", previousState);
    else Reflect.deleteProperty(browser, "state");
    if (popStateDescriptor) Object.defineProperty(popStatePrototype, "state", popStateDescriptor);
  };
  try {
    Object.defineProperty(browser, "state", { configurable: true, get: () => appValue(rawState()) });
    // Change the read, not dispatch: even an earlier capture listener or onpopstate gets the
    // payload of this entry. TanStack's listener reads privateHistory.state instead of event.state.
    // Synthetic PopStateEvents and Navigation API entry state are independent of this envelope.
    Object.defineProperty(popStatePrototype, "state", { ...popStateDescriptor, get(this: PopStateEvent) {
      const state = readPopState.call(this);
      return this.isTrusted ? appValue(state) : state;
    } });
    browser.pushState = wrap(true, privateHistory.pushState);
    browser.replaceState = wrap(false, privateHistory.replaceState);
  } catch (error) {
    unsubscribeHistory();
    underlying.destroy();
    restoreBrowser();
    throw error;
  }

  const history: RouterHistory = {
    ...underlying,
    get location() { return restored ?? underlying.location; },
    get length() { return underlying.length; },
    subscribe: listener => underlying.subscribe(event => {
      if (event.location !== skipped) listener(event);
    }),
    push: (href, state, options) => {
      // A real push to the address already shown adopts that entry.
      if (href === underlying.location.href && shallow(rawState())) underlying.replace(href, state, options);
      else underlying.push(href, state, options);
    },
    destroy: () => {
      if (win[installed]?.history !== history) return;
      disconnect?.();
      unsubscribeHistory();
      underlying.destroy();
      restoreBrowser();
      Reflect.deleteProperty(win, installed);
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
      const mount = next.basepath.replace(/\/+$/, "");
      const { pathname } = win.location;
      if (entry && mount && pathname !== mount && !pathname.startsWith(`${mount}/`)) {
        // The router would prepend its base path, loading a different URL. Reload this entry as-is.
        win.location.reload();
        return;
      }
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
        } else if (toLocation.publicHref === underlying.location.href && shallow(rawState())) {
          // An explicit refresh can adopt the visible path without another History API call.
          const state = { ...(rawState() as State) };
          Reflect.deleteProperty(state, marker);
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
