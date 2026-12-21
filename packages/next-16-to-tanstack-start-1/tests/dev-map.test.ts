// vite dev's map of which pages include each server action is kept as modules arrive (each page's walk
// continued, or redone when a module it reached lost something) instead of being recomputed on every write.
// These tests hold it to the map computed from scratch over the same modules, after every step of random
// sessions, and hold its cost to the size of the app.
import { mkdirSync, mkdtempSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseAst } from "rolldown/parseAst";
import { createServer } from "vite";

import { serverFunctionPages, type ServerFunctionPages } from "../stand-ins/server-function-pages.ts";
import { coldDev, scalingApp } from "./tools/dev-map-scaling.mjs";

/**
 * Waits for vite dev's debounced dev-map write to land and settle (no change for 400 ms, up to 3 s), so the test's
 * folder isn't removed under a write still pending: the delay grows with the last write's duration under load.
 */
async function writesSettled(root: string): Promise<void> {
  const file = join(root, "node_modules/.next-to-start/server-function-pages.json");
  const mtime = () => {
    try {
      return statSync(file).mtimeMs;
    } catch {
      return -1;
    }
  };
  let last = mtime();
  let since = Date.now();
  for (const started = Date.now(); Date.now() - started < 3000; await new Promise((done) => setTimeout(done, 20))) {
    const now = mtime();
    if (now !== last) {
      last = now;
      since = Date.now();
    } else if (Date.now() - since >= 400) return;
  }
}

type Api = { devPages: () => ServerFunctionPages; computedPages: () => ServerFunctionPages; failNextDevUpdate: () => void };

function random(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s ^ (s >>> 15), 2246822507) + 0x9e3779b9) >>> 0) / 2 ** 32);
}

/** A random version of each module: imports (named, namespace, lazy), re-exports, exported and module-level actions. */
function variant(rand: () => number, path: string, others: string[], index: number): string {
  const pick = <T>(items: T[]) => items[Math.floor(rand() * items.length)] as T;
  const from = (target: string) => {
    const rel = relative(dirname(path), target).replace(/\.tsx?$/, "");
    return rel.startsWith(".") ? rel : `./${rel}`;
  };
  const lines: string[] = [];
  const count = Math.floor(rand() * 4);
  for (let i = 0; i < count; i++) {
    const target = from(pick(others));
    const kind = rand();
    if (kind < 0.55) lines.push(`import { ${pick(["a", "b", "c", "r"])} as i${i} } from "${target}";`);
    else if (kind < 0.7) lines.push(`import * as n${i} from "${target}";`);
    else if (kind < 0.85) lines.push(`const lazy${i} = () => import("${target}");`);
    else lines.push(`import "${target}";`);
  }
  if (rand() < 0.4) lines.push(rand() < 0.5 ? `export * from "${from(pick(others))}";` : `export { ${pick(["a", "b", "c", "r"])} as r } from "${from(pick(others))}";`);
  for (const name of ["a", "b", "c"]) if (rand() < 0.35) lines.push(`export const ${name} = serverAction(${name}${index}$fn, 1);`);
  if (rand() < 0.2) lines.push(`const own = serverAction(own${index}$fn, 1);`);
  if (path.startsWith("src/routes/") && !path.includes("/-") && rand() < 0.9)
    lines.unshift(`import { createFileRoute } from "@tanstack/react-router";`), lines.push(`export const Route = createFileRoute("/${path.split("/")[2]}/")({});`);
  return `${lines.join("\n")}\n`;
}

test("the dev map kept as modules arrive, change and go is the map computed from scratch, after every step", async () => {
  for (let seed = 1; seed <= 60; seed++) {
    const rand = random(seed);
    const root = mkdtempSync(join(tmpdir(), "dev-map-"));
    try {
      const paths = [
        "src/routes/r0/index.tsx", "src/routes/r1/index.tsx", "src/routes/r2/index.tsx", "src/routes/r1/-helper.ts",
        ...Array.from({ length: 9 }, (_, i) => `app/m${i}.ts`),
      ];
      const current: Record<string, string> = {};
      const write = (path: string, text: string) => {
        mkdirSync(dirname(join(root, path)), { recursive: true });
        writeFileSync(join(root, path), text);
        current[path] = text;
      };
      for (const [i, path] of paths.entries()) write(path, variant(rand, path, paths.filter((p) => p !== path), i));
      const plugin = serverFunctionPages({ log: () => {} });
      (plugin.configResolved as Function)({ root, command: "serve" });
      let unlink: (path: string) => void = () => {};
      (plugin.configureServer as Function)({ watcher: { on: (_event: string, fn: (path: string) => void) => (unlink = fn) } });
      const transform = (plugin.transform as { handler: Function }).handler;
      const api = (plugin as unknown as { api: Api }).api;
      const context = (environment: string) => ({
        environment: { name: environment },
        parse: (code: string, options: object) => parseAst(code, options as never),
        error: (message: string) => {
          throw new Error(message);
        },
        resolve: async (specifier: string, importer: string) => {
          if (!specifier.startsWith(".")) return { id: join(root, "node_modules", specifier, "index.js"), external: true };
          const base = resolve(dirname(importer), specifier);
          for (const ext of ["", ".ts", ".tsx"]) if (current[relative(root, `${base}${ext}`)] !== undefined) return { id: `${base}${ext}`, external: false };
          return null;
        },
      });
      for (let step = 0; step < 50; step++) {
        const index = Math.floor(rand() * paths.length);
        const path = paths[index] as string;
        const action = rand();
        let what: string;
        if (action < 0.12) {
          unlink(join(root, path));
          what = `unlink ${path}`;
        } else {
          // An edit now and then; otherwise the same text in another environment (or again).
          if (action < 0.45) write(path, variant(rand, path, paths.filter((p) => p !== path), index));
          const environment = ["client", "ssr", "rsc"][Math.floor(rand() * 3)] as string;
          await transform.call(context(environment), current[path], join(root, path));
          what = `${environment} ${path}${action < 0.45 ? " (edited)" : ""}`;
        }
        assert.deepEqual(api.devPages(), api.computedPages(), `seed ${seed}, step ${step}: ${what}`);
      }
      // The write the last step scheduled, before the folder goes.
      await writesSettled(root);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }
});

test("a cold dev session's map costs CPU in proportion to the app: 4× the modules, well under 16× the time", async () => {
  // Before, every write walked every page over the whole graph: 4× the modules (and pages) took ~40× the CPU
  // (0.38 s to 12.7 s, 495 to 1,964 modules), and on codemod-app 107 s of a 169 s cold start.
  const small = await coldDev(scalingApp(4));
  const large = await coldDev(scalingApp(16));
  assert.ok(large.modules >= 3.5 * small.modules, `${small.modules} -> ${large.modules} modules`);
  const ratio = large.cpuMs / small.cpuMs;
  assert.ok(ratio < 10, `plugin CPU ${Math.round(small.cpuMs)} ms -> ${Math.round(large.cpuMs)} ms (${ratio.toFixed(1)}×) for ${small.modules} -> ${large.modules} modules`);
  // And the map it ends with is the one a build would compute.
  assert.equal(Object.keys(large.map.routes).length, 160);
});

test("an update that fails part-way leaves no page with its old reach: every page is walked again", async () => {
  // Review of df72b123: a throw after a module's facts were replaced but before its pages were marked would
  // have kept the pages' old, wider reach. Here the page module drops its import of the action module, and
  // that update fails at exactly that point.
  const root = mkdtempSync(join(tmpdir(), "dev-map-fault-"));
  const files: Record<string, string> = {
    "src/routes/admin/index.tsx": `import { createFileRoute } from "@tanstack/react-router";\nimport Page from "../../../app/admin/page";\nexport const Route = createFileRoute("/admin/")({ component: Page });\n`,
    "app/admin/page.tsx": `import { remove } from "../actions";\nexport default function Page() { return remove; }\n`,
    "app/actions.ts": `export const remove = serverAction(remove$fn, 1);\n`,
  };
  const logs: string[] = [];
  try {
    for (const [path, text] of Object.entries(files)) {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), text);
    }
    const plugin = serverFunctionPages({ log: (line) => logs.push(line) });
    (plugin.configResolved as Function)({ root, command: "serve" });
    const transform = (plugin.transform as { handler: Function }).handler;
    const api = (plugin as unknown as { api: Api }).api;
    const context = {
      environment: { name: "client" },
      parse: (code: string, options: object) => parseAst(code, options as never),
      error: (message: string) => {
        throw new Error(message);
      },
      resolve: async (specifier: string, importer: string) => {
        if (!specifier.startsWith(".")) return { id: join(root, "node_modules", specifier, "index.js"), external: true };
        const base = resolve(dirname(importer), specifier);
        for (const ext of ["", ".ts", ".tsx"]) if (files[relative(root, `${base}${ext}`)] !== undefined) return { id: `${base}${ext}`, external: false };
        return null;
      },
    };
    for (const path of Object.keys(files)) await transform.call(context, files[path], join(root, path));
    assert.deepEqual(api.devPages().actions["app/actions.ts#remove$fn"], ["src/routes/admin/index.tsx"], "reached before the edit");
    files["app/admin/page.tsx"] = `export default function Page() { return null; }\n`;
    api.failNextDevUpdate();
    await transform.call(context, files["app/admin/page.tsx"], join(root, "app/admin/page.tsx"));
    assert.match(logs.join("\n"), /the dev map's update failed \(app\/admin\/page\.tsx: injected failure\)/);
    assert.deepEqual(api.devPages().actions["app/actions.ts#remove$fn"], [], "after the failed update, the page no longer reaches the action");
    assert.deepEqual(api.devPages(), api.computedPages());
    await writesSettled(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("vite dev: reading a module's imports registers no package with the dependency optimizer; aliased and workspace modules are still followed", async () => {
  // Resolving a package from a browser module registers it with Vite's optimizer. An import TypeScript erases
  // is one Vite's scan never has, so a package registered for it is bundled late, and Vite reloads the page
  // when that changes a bundle already served (tests/tools/cold-dev-reload.mjs, in a browser).
  const root = realpathSync(mkdtempSync(join(tmpdir(), "dev-map-optimizer-")));
  const write = (path: string, text: string) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  };
  const installed = (name: string, source: string) => {
    write(`node_modules/${name}/package.json`, JSON.stringify({ name, version: "1.0.0", main: "index.js" }));
    write(`node_modules/${name}/index.js`, source);
  };
  try {
    write("package.json", JSON.stringify({ name: "app", private: true, type: "module" }));
    write("node_modules/@tanstack/react-router/package.json", JSON.stringify({ name: "@tanstack/react-router", version: "1.0.0", type: "module", exports: "./index.js" }));
    write("node_modules/@tanstack/react-router/index.js", "export const createFileRoute = () => (options) => options;\n");
    installed("types-dep", "exports.shape = 1;\n");
    installed("unused-name-dep", "exports.Widget = class Widget {};\n");
    installed("used-dep", "exports.used = 1;\n");
    // Installed, but the config's alias points the name at one of the app's modules.
    installed("shadowed-dep", "exports.shadowAction = 1;\n");
    write("app/shadow.ts", "export const shadowAction = serverAction(shadow$fn, 1);\n");
    // A workspace package: linked into node_modules, its files outside it.
    write("packages/linked/package.json", JSON.stringify({ name: "linked", version: "1.0.0", type: "module", exports: "./index.ts" }));
    write("packages/linked/index.ts", "export const linkedAction = serverAction(linked$fn, 1);\n");
    symlinkSync(join(root, "packages/linked"), join(root, "node_modules/linked"), "dir");
    write("src/routes/r/index.tsx", `import { createFileRoute } from "@tanstack/react-router";
import { type Shape } from "types-dep";
import { Widget } from "unused-name-dep";
import { used } from "used-dep";
import { shadowAction } from "shadowed-dep";
import { linkedAction } from "linked";
export const Route = createFileRoute("/r/")({});
export const sides = (shape: Shape, widget?: Widget) => [shape, widget, used, shadowAction, linkedAction];
`);
    const plugin = serverFunctionPages({ log: () => {} });
    const server = await createServer({
      root, configFile: false, logLevel: "silent", appType: "custom",
      cacheDir: join(root, "node_modules/.vite"),
      server: { middlewareMode: true, ws: false, watch: null },
      optimizeDeps: { entries: [] },
      resolve: { alias: [{ find: /^shadowed-dep$/, replacement: join(root, "app/shadow.ts") }] },
      plugins: [plugin],
    });
    try {
      const client = server.environments.client;
      // As the browser loads them: the route, then what it imports.
      await client.transformRequest("/src/routes/r/index.tsx");
      await client.transformRequest("/app/shadow.ts");
      await client.transformRequest("/packages/linked/index.ts");
      const metadata = client.depsOptimizer?.metadata;
      assert.ok(metadata, "the browser environment has a dependency optimizer");
      const registered = [...Object.keys(metadata.optimized), ...Object.keys(metadata.discovered)].sort();
      // What the module imports once compiled, and nothing else.
      assert.deepEqual(registered, ["@tanstack/react-router", "used-dep"]);
      const pages = (plugin as unknown as { api: Api }).api.devPages();
      assert.deepEqual(pages.routes, { "src/routes/r/index.tsx": "/r/" });
      assert.deepEqual(pages.actions, {
        "app/shadow.ts#shadow$fn": ["src/routes/r/index.tsx"],
        "packages/linked/index.ts#linked$fn": ["src/routes/r/index.tsx"],
      });
    } finally {
      await server.close();
      await writesSettled(root);
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
