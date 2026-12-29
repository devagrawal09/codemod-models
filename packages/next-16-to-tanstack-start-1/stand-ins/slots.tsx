// Next.js's parallel route slots (`@modal` folders) and the intercepting routes inside them (`(.)photo`), on
// TanStack Router. Written by the Next.js to TanStack Start codemod.
// Run npm run test:built and tests/tools/parallel-slots-parity.mjs after changing this file.
//
// TanStack Router matches one branch of routes for a URL, so a slot isn't a route here. The layout that takes the
// slot as a prop gets a <SlotOutlet> for it, and the migration writes the slot's pages into a table beside that
// layout's route (`-slots.tsx`). The outlet shows what Next.js shows:
//
// - A document load, or a navigation to a URL one of the slot's own pages serves: that page; else `default.tsx`.
// - A navigation (next/link, router.push, router.replace) to a URL an intercepting route of the slot serves, from
//   the URL of the folder the `(.)` folder is in or below it: the page under the slot stays as it is, the slot
//   shows the intercepting page, and the address bar shows the URL. The router gets there by navigating to the
//   location it is already at with the URL as a mask (route masking): Back closes it, Forward reopens it, and a
//   reload or a load of the URL is the URL's own page, as in Next.js.
// - A navigation to a URL nothing in the slot serves: what the slot showed before stays (Next.js keeps a slot's
//   active state on a navigation; only a load shows the default). Back and Forward show what that history entry
//   showed.
import { Await, useRouterState, type AnyRouter } from "@tanstack/react-router";
// Read from the namespace: next/navigation imports this module, Server Components import that, and React's
// server build has no effects, refs or stores to name in an import.
import * as React from "react";
import { createElement, Suspense, useMemo, type ComponentType, type ReactNode } from "react";
import { nextParams, selectedSegments, type NextParams, type ParamSpec, type SegmentSpec } from "./next/route-params";
import { syncable } from "./next/syncable";
import { DeferredRouteResult, ROUTE_FAILURE_MESSAGE } from "./route-result";
import type { RouteTerminal } from "./route-work";
import { parseSearch } from "./search";

/** The history state that holds the URL an intercepting route shows, on the location the page under it is at. */
const INTERCEPTED = "__nextToStartIntercepted";

/** One URL segment of a slot page: a literal, or `[name]`, `[...name]`, `[[...name]]`. */
export type SlotSegment = string | readonly [kind: "param" | "splat" | "optionalSplat", name: string];

/** What a slot page is rendered with: Next.js's params (each item encoded, as a page gets them) and the search. */
export interface SlotData {
  params: NextParams;
  search: Record<string, unknown>;
}

/** What renders a slot page or `default.tsx`: a server function for a Server Component, else the component. */
export interface SlotView {
  /** A Server Component: the server function that renders it, answering as recoverRouteWork does. */
  load?: (data: SlotData) => Promise<unknown>;
  /** A Client Component. */
  component?: ComponentType<never>;
}

export interface SlotPage extends SlotView {
  segments?: SegmentSpec;
  /** The URL the page serves, from the root. */
  path: readonly SlotSegment[];
  /** Its params, as src/start/next/route-params.ts reads them from the matched path. */
  params: ParamSpec;
  /** An intercepting route: the URL of the folder its `(.)` folder is in. Navigations from there or below open it. */
  from?: readonly SlotSegment[];
  /** Whether the page reads searchParams: then a new search renders it again. */
  search?: boolean;
  /** The slot's own layouts around the page (Client Components), outermost first. */
  layouts?: readonly ComponentType<never>[];
  /** The nearest loading file, and how many of `layouts` are outside its boundary. */
  pending?: ComponentType;
  layoutsOutsidePending?: number;
}

export interface Slot {
  /** Intercepting routes first, then in Next.js's order: a literal segment before a dynamic one, a catch-all last. */
  pages: readonly SlotPage[];
  /** `default.tsx`, or null when there is none or it renders nothing. */
  fallback: SlotView | null;
}

/** The slot contents a layout's loader started for the location it loaded at, by slot name. */
export type StartedSlots = Record<string, { key: string; result: Promise<unknown> | null; segments?: string[] | undefined }>;

interface Place {
  pathname: string;
  search: Record<string, unknown>;
  state?: unknown;
}

interface Match {
  page: SlotView & Pick<SlotPage, "segments" | "layouts" | "pending" | "layoutsOutsidePending">;
  key: string;
  data: SlotData;
}

function segmentsOf(pathname: string): string[] {
  return pathname.split("/").filter(Boolean);
}

function decoded(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

/** TanStack-shaped params (`id`, `_splat`) when `path` is `pattern`'s URL, or under it with `prefix`. */
function matchPath(pattern: readonly SlotSegment[], path: readonly string[], prefix = false): Record<string, string> | null {
  const params: Record<string, string> = {};
  for (const [index, part] of pattern.entries()) {
    const segment = path[index];
    if (typeof part === "string") {
      if (segment === undefined || decoded(segment) !== part) return null;
    } else if (part[0] === "param") {
      if (segment === undefined) return null;
      params[part[1]] = decoded(segment);
    } else {
      const rest = path.slice(index);
      if (!rest.length && part[0] === "splat") return null;
      params["_splat"] = rest.map(decoded).join("/");
      return params;
    }
  }
  return prefix || path.length === pattern.length ? params : null;
}

function splitHref(href: string): { pathname: string; searchStr: string; hash: string } | null {
  if (!href.startsWith("/") || href.startsWith("//")) return null;
  const [beforeHash, hash = ""] = href.split("#", 2) as [string, string | undefined];
  const [pathname, searchStr = ""] = beforeHash.split("?", 2) as [string, string | undefined];
  return { pathname, searchStr, hash };
}

/** The URL an intercepting route shows over `location`, as the navigation that opened it spelled it. */
export function interceptedHref(location: { state?: unknown }): string | undefined {
  const state = location.state as Record<string, unknown> | undefined;
  const href = state?.[INTERCEPTED];
  return typeof href === "string" ? href : undefined;
}

/** The slot page for a location: an intercepting route when the location carries one's URL, else one of its own. */
function matchSlot(slot: Slot, location: Place): Match | null {
  const intercepted = splitHref(interceptedHref(location) ?? "");
  const shown = intercepted
    ? { pathname: intercepted.pathname, search: parseSearch(intercepted.searchStr) as Record<string, unknown> }
    : location;
  const path = segmentsOf(shown.pathname);
  const under = segmentsOf(location.pathname);
  // A navigation an intercepting route takes shows that route in its slot and nothing new anywhere else: a
  // slot's own pages (a catch-all that closes it) aren't matched against the URL then, and what it showed stays.
  const candidates = intercepted
    ? slot.pages.filter((page) => page.from && matchPath(page.from, under, true))
    : slot.pages.filter((page) => !page.from);
  for (const page of candidates) {
    const params = matchPath(page.path, path);
    if (!params) continue;
    const search = page.search ? shown.search : {};
    return {
      page,
      key: JSON.stringify([slot.pages.indexOf(page), path, search]),
      data: { params: nextParams(params, `/${path.join("/")}`, page.params, "page"), search },
    };
  }
  return null;
}

function selection(match: Match | null): string[] | undefined {
  if (!match) return ["__DEFAULT__"];
  return match.page.segments && selectedSegments(match.page.segments, match.data.params);
}

const NO_DATA: SlotData = { params: {}, search: {} };

/**
 * Start each slot's content for the location a layout loads at, in the layout route's loader: the document
 * response streams it and the browser hydrates it, like a page. Next.js renders every slot of a layout it
 * renders, whether or not the layout shows it.
 */
export function startSlots(slots: Record<string, Slot>, location: Place): StartedSlots {
  const started: StartedSlots = {};
  for (const [name, slot] of Object.entries(slots)) {
    const match = matchSlot(slot, location);
    const result = match ? match.page.load?.(match.data) : slot.fallback?.load?.(NO_DATA);
    // The outlet reads a failure where it renders; one nothing renders isn't an unhandled rejection.
    result?.catch(() => undefined);
    started[name] = { key: match?.key ?? "", result: result ?? null, segments: selection(match) };
  }
  return started;
}

// The slots the page shows now: next/link and useRouter() ask them whether a navigation is intercepted, and
// useParams() adds the params of the pages they show.
const mounted = new Map<object, { slot: Slot; params: NextParams; route: string; name: string; segments: string[] | undefined }>();
const listeners = new Set<() => void>();
let slotParams: NextParams = {};
const NO_PARAMS: NextParams = {};
const NO_SEGMENTS: string[] = [];

function publish() {
  slotParams = Object.assign({}, ...[...mounted.values()].map((entry) => entry.params)) as NextParams;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** Use the loader on the server and during hydration. On soft navigations the outlet can
 * keep a previous selection even though the new URL would render the default on reload. */
export function useSlotSegments(route: string, name: string, data: unknown): string[] | undefined {
  const slots = (data as { nextToStartSlots?: StartedSlots } | undefined)?.nextToStartSlots;
  // An absent key selects nothing. A known interception with no spec uses the URL fallback.
  const initial = slots && Object.hasOwn(slots, name) ? slots[name]?.segments : NO_SEGMENTS;
  return React.useSyncExternalStore(subscribe, () => {
    for (const slot of mounted.values()) if (slot.route === route && slot.name === name) return slot.segments;
    return initial;
  }, () => initial);
}

/** The params of the pages the mounted slots show: Next.js's useParams() reads every parallel route's. */
export function useSlotParams(): NextParams {
  return React.useSyncExternalStore(subscribe, () => slotParams, () => NO_PARAMS);
}

/**
 * The navigation that shows `href` in a slot, when an intercepting route of a mounted slot serves it from where
 * the router is; else null, and the navigation is an ordinary one. The router stays at its location with `href`
 * as the mask, so a reload (unmaskOnReload) or a load of the URL is the URL's own page.
 */
export function interceptedNavigation(router: AnyRouter, href: string): Record<string, unknown> | null {
  if (!mounted.size) return null;
  const target = splitHref(href);
  if (!target) return null;
  const location = router.latestLocation;
  const path = segmentsOf(target.pathname);
  const under = segmentsOf(location.pathname);
  const intercepts = [...mounted.values()].some(({ slot }) =>
    slot.pages.some((page) => page.from && matchPath(page.from, under, true) && matchPath(page.path, path)));
  if (!intercepts) return null;
  const search = parseSearch(target.searchStr);
  return {
    to: location.pathname,
    search: location.search,
    hash: location.hash,
    state: { [INTERCEPTED]: href },
    mask: { to: target.pathname, search, hash: target.hash, unmaskOnReload: true },
  };
}

type Outcome = { ok: true; value: { page: ReactNode } } | { ok: false; failure: RouteTerminal };

function SlotFailure(digest: string) {
  return <p role="alert" data-error-digest={digest}>{ROUTE_FAILURE_MESSAGE}</p>;
}

/** A Client Component page or layout gets Next.js's props: params and searchParams as promises that also read synchronously. */
function ClientView({ component, data, children }: { component: ComponentType<never>; data: SlotData; children?: ReactNode }) {
  const Component = component as ComponentType<{ params: unknown; searchParams?: unknown; children?: ReactNode }>;
  const pageProps = useMemo(() => ({ params: syncable(data.params), searchParams: syncable(data.search) }), [data]);
  return children === undefined ? <Component {...pageProps} /> : <Component params={pageProps.params}>{children}</Component>;
}

function outcomeView(result: Outcome): ReactNode {
  return result.ok ? result.value.page : <DeferredRouteResult failure={result.failure} error={SlotFailure} />;
}

/** How long a page the outlet loads may take before its loading file shows. */
const LOADING_GRACE_MS = 100;

type Settled = { ok: true; value: unknown } | { ok: false; error: unknown };
/** How each load an outlet started in the browser ended, kept so one that has ended renders at once. */
const settledLoads = new WeakMap<Promise<unknown>, Settled>();

function trackLoad(load: Promise<unknown>): Promise<unknown> {
  load
    .then((value) => settledLoads.set(load, { ok: true, value }))
    .catch((error: unknown) => settledLoads.set(load, { ok: false, error }));
  return load;
}

/**
 * A page the outlet loads itself after a navigation, rendered without suspending. React holds back what a
 * Suspense boundary reveals until 300 ms after a fallback showed, and every boundary inside that shows its own
 * fallback adds as much again: a dialog whose page took 5 ms showed its loading file and then waited. Next.js
 * shows nothing new until the response starts, so a page that is quick replaces what was there in one step and
 * its loading file is never seen. Here what the slot showed stays for LOADING_GRACE_MS (`before`), then the
 * loading file shows, and the page shows when it arrives.
 */
function OwnLoad({ load, before, pending, children }: {
  load: Promise<unknown>; before: ReactNode; pending: ReactNode; children: (page: ReactNode) => ReactNode;
}) {
  const [, settle] = React.useReducer((count: number) => count + 1, 0);
  const [waited, setWaited] = React.useState<Promise<unknown> | null>(null);
  React.useEffect(() => {
    let live = true;
    // After trackLoad's own handlers, which were added first: the outcome is recorded by then.
    const rerender = () => {
      if (live) settle();
    };
    load.then(rerender).catch(rerender);
    const timer = setTimeout(() => { if (live) setWaited(load); }, LOADING_GRACE_MS);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [load]);
  const settled = settledLoads.get(load);
  if (!settled) return waited === load ? pending : before;
  if (!settled.ok) throw settled.error;
  return children(outcomeView(settled.value as Outcome));
}

/**
 * `own`: the outlet started `started` in the browser (OwnLoad); otherwise the layout's loader did, for a document
 * the server streams and the browser hydrates. `before`: what the slot showed until now.
 */
function SlotContent({ match, started, own, before }: { match: Match; started: Promise<unknown> | null; own: boolean; before: ReactNode }) {
  const { page, data } = match;
  const layouts = page.layouts ?? [];
  const outside = page.layoutsOutsidePending ?? layouts.length;
  const Pending = page.pending;
  // The layouts below the loading file's boundary, then the boundary and the layouts above it.
  const within = (content: ReactNode) => {
    for (const layout of layouts.slice(outside).reverse()) content = <ClientView component={layout} data={data}>{content}</ClientView>;
    return content;
  };
  const around = (content: ReactNode) => {
    if (Pending) content = <Suspense fallback={<Pending />}>{content}</Suspense>;
    for (const layout of layouts.slice(0, outside).reverse()) content = <ClientView component={layout} data={data}>{content}</ClientView>;
    // The slot's own boundary: without a loading file the rest of the page stays while the slot's page loads.
    return <Suspense fallback={null}>{content}</Suspense>;
  };
  if (started && own) {
    // With a loading file, the layouts above its boundary show with it; without one, nothing of the page does.
    return Pending
      ? <OwnLoad load={started} before={before} pending={around(<Pending />)}>{(loaded) => around(within(loaded))}</OwnLoad>
      : <OwnLoad load={started} before={before} pending={before}>{(loaded) => around(within(loaded))}</OwnLoad>;
  }
  const content: ReactNode = started
    ? <Await promise={started as Promise<Outcome>}>{outcomeView}</Await>
    : page.component ? <ClientView component={page.component} data={data} /> : null;
  return around(within(content));
}

/** Before paint in the browser, so a click right after a render finds the slot; nothing on the server. */
function useCommitted(effect: () => void, deps: readonly unknown[]) {
  (typeof window === "undefined" ? React.useEffect : React.useLayoutEffect)(effect, deps);
}

/**
 * What a layout renders where Next.js gave it the slot's prop. `route` is the layout's route id and `name` the
 * slot's, to read what the layout's loader started.
 */
export function SlotOutlet({ slot, route, name }: { slot: Slot; route: string; name: string }) {
  const location = useRouterState({ select: (state) => Object.hasOwn(state.location.state ?? {}, "__nextToStartShallow")
    ? state.resolvedLocation ?? state.location : state.location });
  const started = useRouterState({
    select: (state) => {
      const data = state.matches.find((match) => match.routeId === route)?.loaderData as { nextToStartSlots?: StartedSlots } | undefined;
      return data?.nextToStartSlots?.[name];
    },
  });
  // What each history entry showed, and what the slot shows now: a navigation to a URL nothing in the slot serves
  // keeps the latter, and Back or Forward to an entry shows the former.
  // Kept outside React for the outlet's life (memoryOf): read while rendering, written after each commit.
  const [outlet] = React.useState(() => ({}));
  // The pages this outlet loaded itself, for one load of the layout: router.invalidate() (router.refresh(), a
  // Server Action) loads the layout again, and the slot's pages with it.
  const entry = String((location.state as { __TSR_key?: string } | undefined)?.__TSR_key ?? "");
  const match = useMemo(() => matchSlot(slot, location), [slot, location]);
  const display = useMemo<Shown>(() => {
    const generation = started ?? NOT_STARTED;
    const memory = memoryOf(outlet);
    const loaded = loadsOf(memory, generation);
    // One load per history entry: a navigation to a URL the slot showed before renders its page again, as
    // Next.js does for a page it can't cache (a dialog opened a second time has new data, and its loading file
    // shows again); Back or Forward to an entry shows what was loaded for it.
    const load = (key: string, page: SlotView, data: SlotData): { started: Promise<unknown> | null; own: boolean } => {
      if (started?.key === key) return { started: started.result, own: false };
      const id = JSON.stringify([entry, key]);
      if (!loaded.has(id)) {
        const result = page.load?.(data);
        loaded.set(id, result ? trackLoad(result) : null);
      }
      return { started: loaded.get(id) ?? null, own: true };
    };
    const now = memory.current;
    // What the slot shows until a page it loads itself is there, or has taken long enough for its loading file.
    const before = now?.settled ?? null;
    if (!match) {
      const kept = memory.shown.get(entry) ?? now;
      if (kept) return kept;
      const fallback = slot.fallback;
      if (!fallback) return { key: "", generation, node: null, settled: null, segments: selection(null), params: NO_PARAMS };
      const node = createElement(SlotContent, { key: "", match: { page: fallback, key: "", data: NO_DATA }, ...load("", fallback, NO_DATA), before });
      return { key: "", generation, node, settled: before, segments: selection(null), params: NO_PARAMS };
    }
    if (now && now.key === match.key && now.generation === generation) return now;
    const view = load(match.key, match.page, match.data);
    const node = createElement(SlotContent, { key: match.key, match, ...view, before });
    return { key: match.key, generation, node, settled: view.own && view.started ? before : node, segments: selection(match), params: match.data.params };
  }, [outlet, slot, match, entry, started]);
  const id = React.useRef({});
  useCommitted(() => {
    remember(outlet, entry, display);
    mounted.set(id.current, { slot, route, name, segments: display.segments, params: display.params });
    publish();
  }, [outlet, slot, route, name, entry, display]);
  React.useEffect(() => {
    const key = id.current;
    return () => {
      mounted.delete(key);
      publish();
    };
  }, []);
  return display.node;
}

const NOT_STARTED = {};

interface OutletMemory {
  shown: Map<string, Shown>;
  current: Shown | null;
  loads: WeakMap<object, Map<string, Promise<unknown> | null>>;
}

const memories = new WeakMap<object, OutletMemory>();

function memoryOf(outlet: object): OutletMemory {
  let memory = memories.get(outlet);
  if (!memory) memories.set(outlet, memory = { shown: new Map(), current: null, loads: new WeakMap() });
  return memory;
}

function loadsOf(memory: OutletMemory, generation: object): Map<string, Promise<unknown> | null> {
  let loaded = memory.loads.get(generation);
  if (!loaded) memory.loads.set(generation, loaded = new Map());
  return loaded;
}

function remember(outlet: object, entry: string, display: Shown): void {
  const memory = memoryOf(outlet);
  memory.shown.set(entry, display);
  memory.current = display;
}

interface Shown {
  segments: string[] | undefined;
  key: string;
  /** The layout load it belongs to. */
  generation: object;
  node: ReactNode;
  /**
   * What to show in its place while a later page loads: itself, or for a page the outlet loaded itself, what
   * was there before it (a page still loading isn't something to go back to showing).
   */
  settled: ReactNode;
  params: NextParams;
}
