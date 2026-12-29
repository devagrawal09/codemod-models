import assert from "node:assert/strict";
import { test } from "node:test";
import { registerHooks } from "node:module";

// The workflow itself does not depend on the generated app's browser router.
const hook = registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "@tanstack/react-router") return { shortCircuit: true, url: "data:text/javascript,export const createBrowserHistory = undefined" };
    return next(specifier, context);
  },
});
const { refreshVisiblePage } = await import("../stand-ins/shallow-history.ts");
hook.deregister();

test("refresh drops speculative pages and the old page retired by a simultaneous push", async () => {
  const cache = new Set(["preloaded"]);
  const router = {
    clearCache() { cache.clear(); },
    async invalidate() {
      assert.equal(cache.size, 0, "do not reuse a preload during refresh");
      await Promise.resolve();
      cache.add("previously visible");
    },
  };
  await refreshVisiblePage(router as never);
  assert.equal(cache.size, 0, "Back must not paint the signed-in page while rechecking access");
});

test("overlapping refreshes wait for one trailing load and observe the last cookie change", async () => {
  const calls: string[] = [];
  const releases: (() => void)[] = [];
  let session = "signed in";
  const router = {
    latestLocation: { href: "/", state: { key: "one" } },
    clearCache() {},
    invalidate() {
      calls.push(session);
      return new Promise<void>(resolve => releases.push(resolve));
    },
  };
  const refresh = () => refreshVisiblePage(router as never);
  const first = refresh();
  session = "signed out";
  const all = Promise.all([first, refresh(), refresh()]);
  assert.deepEqual(calls, ["signed in"]);
  let settled = false;
  void all.then(() => { settled = true; });
  releases.shift()!();
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(calls, ["signed in", "signed out"]);
  assert.equal(settled, false);
  releases.shift()!();
  await all;
  assert.equal(settled, true);
});

test("a pending navigation permits three restarts, then queues; a new entry resets the limit", async () => {
  const entry = (key: string) => ({ publicHref: "/account", state: { __TSR_key: key } });
  const releases: (() => void)[] = [];
  const router = {
    latestLocation: entry("first"),
    state: { resolvedLocation: entry("home") },
    clearCache() {},
    invalidate() { return new Promise<void>(resolve => releases.push(resolve)); },
  };
  const refresh = () => refreshVisiblePage(router as never);
  const calls = [refresh(), refresh(), refresh(), refresh()];
  assert.equal(releases.length, 3);
  router.latestLocation = entry("second");
  calls.push(refresh(), refresh());
  assert.equal(releases.length, 5);
  for (const release of releases) release();
  await Promise.all(calls);
});

test("a shallow entry sharing the rendered scroll key still supersedes an old signed-in load", async () => {
  const resolved = { publicHref: "/", state: { __TSR_key: "scroll" } };
  const latest = {
    publicHref: "/",
    state: { __TSR_key: "scroll", __nextToStartShallow: { navigationId: "scroll" } },
  };
  const paints: string[] = [];
  let session = "PRIVATE";
  let revision = 0;
  let release!: () => void;
  const held = new Promise<void>(resolve => { release = resolve; });
  const router = {
    latestLocation: latest,
    state: { resolvedLocation: resolved },
    clearCache() {},
    async invalidate() {
      const current = ++revision;
      const response = session;
      if (response === "PRIVATE") await held;
      if (current === revision) paints.push(response);
    },
  };
  const first = refreshVisiblePage(router as never);
  session = "OUT";
  const second = refreshVisiblePage(router as never);
  release();
  await Promise.all([first, second]);
  assert.deepEqual(paints, ["OUT"]);
});
