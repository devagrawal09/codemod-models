import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";
import { test, type TestContext } from "node:test";
import { JSDOM } from "jsdom";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { usePathname as useNextPathname } from "next/navigation.js";
import ts from "typescript";

// Stand-in imports are resolved by Vite in the migrated app.
const standIns = new URL("../stand-ins/", import.meta.url).href;
const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (context.parentURL?.startsWith(standIns) && /^\.\.?\//.test(specifier) && !/\.[cm]?[jt]sx?$/.test(specifier)) {
      try {
        return next(`${specifier}.ts`, context);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ERR_MODULE_NOT_FOUND") throw error;
        return next(`${specifier}.tsx`, context);
      }
    }
    // The Node test has a DOM but normally picks TanStack's server-only store.
    if (specifier === "@tanstack/router-core/isServer") {
      return next(specifier, { ...context, conditions: ["development", ...context.conditions] });
    }
    return next(specifier, context);
  },
  load(url, context, next) {
    if (!url.startsWith(standIns) || !/\.tsx?$/.test(url)) return next(url, context);
    const fileName = fileURLToPath(url);
    const { outputText } = ts.transpileModule(readFileSync(fileName, "utf8"), {
      fileName,
      compilerOptions: { target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.ESNext, jsx: ts.JsxEmit.ReactJSX },
    });
    return { format: "module", source: outputText, shortCircuit: true };
  },
});
const { usePathname } = await import("../stand-ins/next/navigation.ts");
const { createMemoryHistory, createRootRoute, createRouter, RouterContextProvider } = await import("@tanstack/react-router");
hooks.deregister();

function Pathname({ usePath }: { usePath: () => string }) {
  const pathname = usePath();
  return createElement("output", null, pathname === null ? "no pathname" : pathname);
}

function mountDom(t: TestContext) {
  const { window } = new JSDOM("<main></main>", { url: "https://example.invalid/address-bar" });
  const globals = { window, self: window, document: window.document, IS_REACT_ACT_ENVIRONMENT: true };
  Object.assign(globalThis, globals);
  const container = window.document.querySelector("main")!;
  const root = createRoot(container);
  t.after(async () => {
    await act(() => root.unmount());
    window.close();
    for (const name of Object.keys(globals)) Reflect.deleteProperty(globalThis, name);
  });
  return { root, container };
}

test("stock Next and the migrated hook render null without a router in the DOM", async (t) => {
  const { root, container } = mountDom(t);
  await act(() => root.render(createElement(Pathname, { key: "next", usePath: useNextPathname })));
  assert.equal(container.textContent, "no pathname");
  await act(() => root.render(createElement(Pathname, { key: "start", usePath: usePathname })));
  assert.equal(container.textContent, "no pathname");
});

test("the migrated hook keeps the encoded public pathname and follows mounted URL changes", async (t) => {
  const { root, container } = mountDom(t);
  const history = createMemoryHistory({ initialEntries: ["/preview/caf%C3%A9?q=1#top"] });
  t.after(() => history.destroy());
  const router = createRouter({ routeTree: createRootRoute(), history, basepath: "/preview", isServer: false });
  await act(() => root.render(createElement(RouterContextProvider, {
    router, children: createElement(Pathname, { usePath: usePathname }),
  })));
  assert.equal(container.textContent, "/caf%C3%A9");
  await act(() => {
    // Publish just the URL, as shallow browser history does, without re-rendering the root.
    history.push("/preview/elsewhere");
    router.updateLatestLocation();
    router.stores.location.set(router.latestLocation);
  });
  assert.equal(container.textContent, "/elsewhere");
  await act(() => {
    router.stores.location.set(location => ({
      ...location,
      state: { ...location.state, __nextToStartIntercepted: "/detail?from=elsewhere#top" },
    }));
  });
  assert.equal(container.textContent, "/detail");
});

test("mounted client-component SSR still reads the public request pathname", () => {
  const router = createRouter({
    routeTree: createRootRoute(),
    history: createMemoryHistory({ initialEntries: ["/resolved"] }),
    context: { nextToStartContext: () => ({ nextToStartPublicPath: "/shown" }) },
    isServer: true,
  });
  assert.equal(renderToString(createElement(RouterContextProvider, {
    router, children: createElement(Pathname, { usePath: usePathname }),
  })), "<output>/shown</output>");
});

test("rewritten SSR strips the configured base once from the public pathname", () => {
  const router = createRouter({
    routeTree: createRootRoute(),
    history: createMemoryHistory({ initialEntries: ["/mount/resolved"] }),
    basepath: "/mount",
    context: { nextToStartContext: () => ({ nextToStartPublicPath: "/mount/mount/shown" }) },
    isServer: true,
  });
  assert.equal(renderToString(createElement(RouterContextProvider, {
    router, children: createElement(Pathname, { usePath: usePathname }),
  })), "<output>/mount/shown</output>");
});
