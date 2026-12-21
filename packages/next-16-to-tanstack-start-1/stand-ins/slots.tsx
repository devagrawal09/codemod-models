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
import { nextParams, type NextParams, type ParamSpec } from "./next/route-params";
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
export type StartedSlots = Record<string, { key: string; result: Promise<unknown> | null }>;

interface Place {
  pathname: string;
  search: Record<string, unknown>;
  state?: unknown;
}

interface Match {
  page: SlotView & Pick<SlotPage, "layouts" | "pending" | "layoutsOutsidePending">;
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
    started[name] = { key: match?.key ?? "", result: result ?? null };
  }
  return started;
}

// The slots the page shows now: next/link and useRouter() ask them whether a navigation is intercepted, and
// useParams() adds the params of the pages they show.
const mounted = new Map<object, { slot: Slot; params: NextParams }>();
const listeners = new Set<() => void>();
let slotParams: NextParams = {};
const NO_PARAMS: NextParams = {};

function publish() {
  slotParams = Object.assign({}, ...[...mounted.values()].map((entry) => entry.params)) as NextParams;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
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
  const props = useMemo(() => ({ params: syncable(data.params), searchParams: syncable(data.search) }), [data]);
  return children === undefined ? <Component {...props} /> : <Component params={props.params}>{children}</Component>;
}

function SlotContent({ match, started }: { match: Match; started: Promise<unknown> | null }) {
  const { page, data } = match;
  let content: ReactNode = started
    ? (
      <Await promise={started as Promise<Outcome>}>
        {(result) => result.ok ? result.value.page : <DeferredRouteResult failure={result.failure} error={SlotFailure} />}
      </Await>
    )
    : page.component ? <ClientView component={page.component} data={data} /> : null;
  const layouts = page.layouts ?? [];
  const outside = page.layoutsOutsidePending ?? layouts.length;
  const Pending = page.pending;
  for (const [index, layout] of [...layouts.entries()].reverse()) {
    if (Pending && index === outside - 1) content = <Suspense fallback={<Pending />}>{content}</Suspense>;
    content = <ClientView component={layout} data={data}>{content}</ClientView>;
  }
  if (Pending && outside === 0) content = <Suspense fallback={<Pending />}>{content}</Suspense>;
  // The slot's own boundary: without a loading file the rest of the page stays while the slot's page loads.
  return <Suspense fallback={null}>{content}</Suspense>;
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
  const location = useRouterState({ select: (state) => state.location });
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
    const load = (key: string, page: SlotView, data: SlotData) => {
      if (started?.key === key) return started.result;
      if (!loaded.has(key)) loaded.set(key, page.load?.(data) ?? null);
      return loaded.get(key) ?? null;
    };
    if (!match) {
      const kept = memory.shown.get(entry) ?? memory.current;
      if (kept) return kept;
      const fallback = slot.fallback;
      if (!fallback) return { key: "", generation, node: null, params: NO_PARAMS };
      return { key: "", generation, node: createElement(SlotContent, { key: "", match: { page: fallback, key: "", data: NO_DATA }, started: load("", fallback, NO_DATA) }), params: NO_PARAMS };
    }
    const now = memory.current;
    if (now && now.key === match.key && now.generation === generation) return now;
    return { key: match.key, generation, node: createElement(SlotContent, { key: match.key, match, started: load(match.key, match.page, match.data) }), params: match.data.params };
  }, [outlet, slot, match, entry, started]);
  const id = React.useRef({});
  useCommitted(() => {
    remember(outlet, entry, display);
    mounted.set(id.current, { slot, params: display.params });
    publish();
  }, [outlet, slot, entry, display]);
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
  key: string;
  /** The layout load it belongs to. */
  generation: object;
  node: ReactNode;
  params: NextParams;
}
