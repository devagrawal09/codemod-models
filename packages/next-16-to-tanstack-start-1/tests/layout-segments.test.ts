import assert from "node:assert/strict";
import { test } from "node:test";
import { existsSync, readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { createMemoryHistory, createRootRoute, createRoute, createRouter, Outlet, RouterProvider } from "@tanstack/react-router";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { migrate, outputOf } from "./harness.ts";

registerHooks({
  resolve(name, context, next) {
    if (context.parentURL?.includes("/stand-ins/") && name.startsWith(".") && !/\.tsx?$/.test(name)) {
      return next(name + (existsSync(new URL(`${name}.tsx`, context.parentURL)) ? ".tsx" : ".ts"), context);
    }
    return next(name, context);
  },
  load(url, context, next) {
    if (!url.includes("/stand-ins/") || !/\.tsx?$/.test(url)) return next(url, context);
    const { outputText } = ts.transpileModule(readFileSync(new URL(url), "utf8"), { fileName: url,
      compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ESNext, jsx: ts.JsxEmit.ReactJSX },
    });
    return { source: outputText, format: "module", shortCircuit: true };
  },
});

const layout = `export default function Layout({ children }) { return <section>{children}</section> }`;
const page = `export default function Page() { return <main>page</main> }`;

test("matched pages retain source groups, including groups without layouts, and named slot paths", async () => {
  const out = await migrate({
    "app/(first)/layout.tsx": layout,
    "app/(first)/(second)/catalog/layout.tsx": layout,
    "app/(first)/(second)/catalog/[id]/[...tail]/page.tsx": page,
    "app/shop/layout.tsx": `export default function Layout({ children, pane }) { return <>{children}{pane}</> }`,
    "app/shop/detail/page.tsx": page,
    "app/shop/@pane/default.tsx": page,
    "app/shop/@pane/detail/page.tsx": page,
  });
  assert.match(out["src/routes/_first/(second)/catalog/$id/$.tsx"]!, /nextToStartSegments: \["\(first\)","\(second\)","catalog",\["id"\],\["tail"\]\]/);
  assert.match(out["src/routes/shop/-slots.tsx"]!, /segments: \["\(__SLOT__\)","detail"\]/);
});

// Next 16.2 production oracle: both group levels, encoded slashes and an entire
// catch-all occupy one selection each. Render the hooks under real match contexts.
test("layout selection follows the active branch below each calling layout", async () => {
  const { useSelectedLayoutSegments, useSelectedLayoutSegment } = await import("../stand-ins/next/navigation.ts");
  const { startSlots } = await import("../stand-ins/slots.tsx");
  const render = (name: string, key?: string) => () => {
    const one = useSelectedLayoutSegment(key);
    assert.equal(useSelectedLayoutSegment("absent"), null);
    assert.deepEqual(useSelectedLayoutSegments("absent"), []);
    const all = useSelectedLayoutSegments(key);
    return createElement("div", null, `${name}:${one ?? "none"}:${all.join(";")}`, createElement(Outlet));
  };
  const root = createRootRoute({ component: render("root"), notFoundComponent: () => null });
  const layout = createRoute({ getParentRoute: () => root, id: "_first", component: render("group") });
  const shop = createRoute({ getParentRoute: () => layout, path: "shop", component: render("shop") });
  const leaf = createRoute({ getParentRoute: () => shop, path: "$id/$", component: render("leaf"),
    staticData: { nextToStartPage: "splat", nextToStartSegments: ["(first)", "shop", "(inner)", ["id"], ["tail"]],
      nextToStartParams: [["id", "param", 1], ["tail", "splat", 2]] } });
  const home = createRoute({ getParentRoute: () => root, path: "/", staticData: { nextToStartPage: true, nextToStartSegments: [] } });
  const pane = createRoute({ getParentRoute: () => root, path: "panel", component: render("pane", "inspector"),
    loader: ({ location }) => ({ nextToStartSlots: startSlots({ inspector: { pages: [
      { path: ["panel", "detail"], params: [], segments: ["(__SLOT__)", "detail"] },
    ], fallback: null } }, location) }) });
  const detail = createRoute({ getParentRoute: () => pane, path: "detail", staticData: { nextToStartPage: true, nextToStartSegments: ["panel", "detail"] } });
  const index = createRoute({ getParentRoute: () => pane, path: "/", staticData: { nextToStartPage: true, nextToStartSegments: ["panel"] } });
  const tree = root.addChildren([home, layout.addChildren([shop.addChildren([leaf])]), pane.addChildren([detail, index])]);
  const at = async (path: string) => {
    const router = createRouter({ routeTree: tree, basepath: "/base", history: createMemoryHistory({ initialEntries: [`/base${path}`] }) });
    await router.load();
    return renderToStaticMarkup(createElement(RouterProvider, { router }));
  };
  const nested = await at("/shop/a%20b/x%2Fy/z");
  assert.ok(nested.includes("root:(first):(first);shop;(inner);a%20b;x%2Fy/z"), nested);
  assert.ok(nested.includes("group:shop:shop;(inner);a%20b;x%2Fy/z"), nested);
  assert.ok(nested.includes("shop:(inner):(inner);a%20b;x%2Fy/z"), nested);
  assert.ok(nested.includes("leaf:none:"), nested);
  assert.match(await at("/"), /root:none:/);
  assert.match(await at("/missing"), /root:_not-found:_not-found/);
  assert.match(await at("/panel/detail"), /pane:detail:\(__SLOT__\);detail/);
  assert.match(await at("/panel"), /pane:none:__DEFAULT__/);
});

test("layout selection reports an intercepted slot that has no ordinary selected branch", async () => {
  const source = "app/shop/@pane/(.)item/page.tsx";
  const { flagged } = await outputOf({
    "app/shop/layout.tsx": `"use client";
import { useSelectedLayoutSegment } from "next/navigation";
export default function Layout({ children, pane }) {
  return <section data-selected={useSelectedLayoutSegment("pane")}>{children}{pane}</section>;
}`,
    "app/shop/page.tsx": page,
    "app/shop/item/page.tsx": page,
    "app/shop/@pane/default.tsx": page,
    [source]: `"use client";
import { useSelectedLayoutSegments } from "next/navigation";
export default function Item() { return <div>{useSelectedLayoutSegments().join()}</div> }`,
  });
  assert.deepEqual(flagged.filter(flag => flag.why.includes("host layout's branch")).map(flag => flag.file), [source]);
  assert.deepEqual(flagged.filter(flag => flag.why.includes("falls back to URL segments")).map(flag => flag.file), [source]);
});
