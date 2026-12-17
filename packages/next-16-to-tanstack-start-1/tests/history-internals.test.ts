import assert from "node:assert/strict";
import { test } from "node:test";
import { createBrowserHistory } from "@tanstack/history";
import { JSDOM } from "jsdom";

// Router's Node entry lets a test opt into the real client path with isServer: false.
const previousEnv = process.env.NODE_ENV;
process.env.NODE_ENV = "test";
const { BaseRootRoute, RouterCore, createNonReactiveMutableStore, createNonReactiveReadonlyStore } = await import("@tanstack/router-core");
if (previousEnv === undefined) delete process.env.NODE_ENV;
else process.env.NODE_ENV = previousEnv;

// Use the actual Router core and browser history, not stubs for the private APIs the adapter calls.
// A Router upgrade must preserve these behaviors, not just leave properties of the same name.
test("shallow history's Router internals still publish locations and settle commits", { timeout: 5000 }, async () => {
  const { window } = new JSDOM("", { url: "http://fixture.invalid/mount/room/a" });
  const history = createBrowserHistory({ window });
  try {
    const router = new RouterCore({ routeTree: new BaseRootRoute({}), history, basepath: "/mount", origin: window.location.origin, isServer: false }, () => ({
      batch: (fn) => fn(),
      createMutableStore: createNonReactiveMutableStore,
      createReadonlyStore: createNonReactiveReadonlyStore,
    }));
    let notifications = 0;
    history.subscribe(() => { notifications++; }); // Adapter subscribed; Router does not call load itself.
    const next = router.parseLocation({ ...history.location, href: "/mount/room/a#edit", hash: "#edit" });
    const pending = router.commitLocation(next);
    const commit = router._commitPromise;
    assert.equal(typeof commit?.resolve, "function", "Router exposes the active commit with a resolve method");
    const push = window.history.pushState;
    let ignoredDuringFlush: boolean | undefined;
    window.history.pushState = function (...args) {
      ignoredDuringFlush = history._ignoreSubscribers;
      return push.apply(this, args);
    };
    history.flush();
    assert.equal(ignoredDuringFlush, true, "native writes during a flush bypass the wrapper");
    assert.equal(history._ignoreSubscribers, false);
    assert.equal(notifications, 1, "the native flush did not notify subscribers a second time");
    router.updateLatestLocation();
    assert.equal(router.latestLocation.publicHref, "/mount/room/a#edit");
    assert.equal(router.latestLocation.pathname, "/room/a", "Router parses the prefix on input");
    router.stores.location.set(router.latestLocation);
    assert.equal(router.state.location, router.latestLocation, "URL hooks can see the new location without a load");
    let settled = false;
    void pending.then(() => { settled = true; });
    await Promise.resolve();
    assert.equal(settled, false, "the caller waits for the active commit");
    commit!.resolve();
    router._commitPromise = undefined;
    await pending;
  } finally {
    history.destroy();
    window.close();
  }
});
