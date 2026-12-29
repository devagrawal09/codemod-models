import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

// Router re-exports this real browser history implementation. The workflow's
// workspace does not install the generated app's React and Router dependencies.
const hook = registerHooks({
  resolve(specifier, context, next) {
    return next(specifier === "@tanstack/react-router" ? "@tanstack/history" : specifier, context);
  },
});
const { refreshVisiblePage, shallowBrowserHistory } = await import("../stand-ins/shallow-history.ts");
hook.deregister();

test("observers installed after hydration see router writes once without turning shallow writes into navigations", async t => {
  const location = new URL("https://example.test/");
  const writes: string[] = [];
  class History {
    value: unknown;
    get state() { return this.value; }
    pushState(data: unknown, _title: string, url?: string | URL | null) {
      this.value = structuredClone(data);
      if (url) location.href = new URL(url, location).href;
      writes.push(location.pathname);
    }
    replaceState = this.pushState;
    back() {}
    forward() {}
    go() {}
  }
  const browser = new History();
  const win = Object.assign(new EventTarget(), {
    location, history: browser, scrollX: 0, scrollY: 0,
    scrollTo(x: number, y: number) { this.scrollX = x; this.scrollY = y; },
  });
  const globals = { window: win, PopStateEvent: class { get state() { return null; } } };
  for (const [name, value] of Object.entries(globals)) {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, value });
    t.after(() => {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else Reflect.deleteProperty(globalThis, name);
    });
  }
  const adapter = shallowBrowserHistory();
  const { history } = adapter;
  try {
    const resolved = { publicHref: "/two", state: history.location.state };
    const navigated: unknown[] = [];
    const router = {
      basepath: "",
      clearCache() {},
      invalidate() { throw new Error("refresh invalidated the old URL"); },
      async navigate(value: unknown) { navigated.push(value); },
      state: { resolvedLocation: resolved },
      latestLocation: { publicHref: "/two", state: history.location.state },
      subscribe: () => () => {},
      stores: { location: { set() {} }, resolvedLocation: { set(next: typeof resolved) { router.state.resolvedLocation = next; } } },
      updateLatestLocation() {
        router.latestLocation = { publicHref: history.location.href, state: history.location.state };
      },
    };
    adapter.connect(router as never);
    const observe = () => {
      const calls: string[] = [];
      const previous = { pushState: browser.pushState, replaceState: browser.replaceState };
      for (const method of ["pushState", "replaceState"] as const) {
        browser[method] = (state, title, url) => {
          previous[method].call(browser, state, title, url);
          assert.equal(location.pathname, url);
          calls.push(`${method} ${location.pathname}`);
        };
      }
      return { calls, remove: () => Object.assign(browser, previous) };
    };
    const first = observe();
    const second = observe();
    const loaded: string[] = [];
    history.subscribe(event => loaded.push(event.location.pathname));
    writes.length = 0;
    history.push("/one");
    history.flush();
    history.replace("/two");
    history.flush();
    const before = history.location.state;
    browser.pushState({ note: 1 }, "", "/alias");
    const expected = ["pushState /one", "replaceState /two", "pushState /alias"];
    assert.deepEqual(first.calls, expected);
    assert.deepEqual(second.calls, expected);
    assert.deepEqual(writes, ["/one", "/two", "/alias"]);
    assert.deepEqual(loaded, ["/one", "/two"]);
    assert.deepEqual(browser.state, { note: 1 });
    const pushed = history.location.state;
    assert.notEqual(pushed.__TSR_key, before.__TSR_key);
    assert.equal(pushed.__TSR_index, before.__TSR_index + 1);
    assert.equal(router.state.resolvedLocation.state.__TSR_key, pushed.__TSR_key);
    assert.equal(router.state.resolvedLocation.publicHref, "/two");
    second.remove();
    history.push("/three");
    history.flush();
    assert.deepEqual(first.calls, [...expected, "pushState /three"]);
    assert.deepEqual(second.calls, expected);
    first.remove();
    history.replace("/four");
    history.flush();
    assert.deepEqual(first.calls, [...expected, "pushState /three"]);
    assert.deepEqual(writes, ["/one", "/two", "/alias", "/three", "/four"]);
    const push = browser.pushState.bind(browser);
    browser.pushState = (data, title, url) => {
      push(data, title, url);
      browser.replaceState({ tracking: true }, "", "?campaign=1");
    };
    history.push("/five");
    history.flush();
    assert.deepEqual(browser.state, { tracking: true });
    const raw = browser.value as { __TSR_index: number; __TSR_key: string; __nextToStartShallow: { anchor: string } };
    assert.equal(raw.__TSR_index, history.location.state.__TSR_index);
    assert.equal(raw.__TSR_key, history.location.state.__TSR_key);
    assert.equal(raw.__nextToStartShallow.anchor, "/five");
    assert.equal(history.location.href, "/five?campaign=1");
    assert.equal(router.latestLocation.publicHref, "/five?campaign=1");
    await refreshVisiblePage(router as never);
    assert.deepEqual(navigated, [{ href: "/five?campaign=1", replace: true }]);
    assert.deepEqual(loaded, ["/one", "/two", "/three", "/four", "/five"]);
    const key = history.location.state.__TSR_key;
    const index = history.location.state.__TSR_index;
    for (const data of [null, { own: 1 }, { ...history.location.state, own: 1, __TSR_key: "app-key", __TSR_index: 8 }]) {
      browser.replaceState(data, "", "?sort=asc");
      assert.deepEqual(browser.state, data);
      assert.equal(history.location.state.__TSR_key, key);
      assert.equal(history.location.state.__TSR_index, index);
    }
    browser.pushState = push;
    router.state.resolvedLocation.publicHref = "/five";
    const firstEntry = browser.value;
    win.scrollTo(8, 640);
    browser.pushState(null, "", "?page=2");
    const secondEntry = browser.value;
    win.scrollTo(0, 270);
    browser.value = firstEntry;
    location.search = "?sort=asc";
    win.dispatchEvent(new Event("popstate"));
    assert.deepEqual([win.scrollX, win.scrollY], [8, 640]);
    browser.value = secondEntry;
    location.search = "?page=2";
    win.dispatchEvent(new Event("popstate"));
    assert.deepEqual([win.scrollX, win.scrollY], [0, 270]);
    assert.deepEqual(loaded, ["/one", "/two", "/three", "/four", "/five"]);
  } finally {
    history.destroy();
  }
});
