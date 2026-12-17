// A synthetic app that scales (pages × action modules × a deep shared import graph), fed to the
// server-function-pages plugin the way a cold `vite dev` does: modules arrive route first, in each
// environment, with short pauses that let the dev map's write run. Measures the plugin's CPU time.
// usage: node tests/tools/dev-map-scaling.mjs [scale...]   (each scale: ~130 × scale modules)
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseAst } from "rolldown/parseAst";

const PLUGIN = new URL("../../stand-ins/server-function-pages.ts", import.meta.url);

/** A seeded generator, so every run builds the same graph. */
function random(seed) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s ^ (s >>> 15), 2246822507) + 0x9e3779b9) >>> 0) / 2 ** 32);
}

/** The fixture's files (relative to the app) at a scale. */
export function scalingApp(scale, seed = 1) {
  const rand = random(seed);
  const pick = (n) => Math.floor(rand() * n);
  const files = {};
  const layers = 8;
  const perLayer = Math.max(1, Math.round((100 * scale) / layers));
  const lib = (layer, i) => `lib/l${layer}/m${i}`;
  for (let layer = 0; layer < layers; layer++)
    for (let i = 0; i < perLayer; i++) {
      const imports = layer + 1 < layers ? [...new Set([pick(perLayer), pick(perLayer), pick(perLayer)])].map((j) => `import { v as v${j} } from "../../${lib(layer + 1, j)}";\n`) : [];
      // A barrel now and then: it re-exports the next layer.
      const reexport = layer + 1 < layers && i % 7 === 0 ? `export { v as w } from "../../${lib(layer + 1, pick(perLayer))}";\n` : "";
      files[`${lib(layer, i)}.ts`] = `${imports.join("")}${reexport}export const v = ${i};\n`;
    }
  const actionModules = 10 * scale;
  for (let i = 0; i < actionModules; i++)
    files[`app/actions/a${i}.ts`] = `import { v } from "../../${lib(pick(layers), pick(perLayer))}";\n` +
      `export const first${i} = serverAction(first${i}$fn, 1, first${i}$action);\nexport const second${i} = serverAction(second${i}$fn, 1, second${i}$action);\nexport const unused${i} = v;\n`;
  const pages = 10 * scale;
  for (let i = 0; i < pages; i++) {
    const libs = Array.from({ length: 5 }, () => lib(pick(3), pick(perLayer)));
    const acts = [pick(actionModules), pick(actionModules)];
    files[`app/p${i}/page.tsx`] =
      libs.map((path, j) => `import { v as l${j} } from "../../${path}";\n`).join("") +
      acts.map((a, j) => `import { ${j ? "second" : "first"}${a} as act${j} } from "../actions/a${a}";\n`).join("") +
      `export default function Page() { return [l0, act0, act1]; }\n`;
    files[`src/routes/p${i}/index.tsx`] = `import { createFileRoute } from "@tanstack/react-router";\nimport Page from "../../../app/p${i}/page";\nexport const Route = createFileRoute("/p${i}/")({ component: Page });\n`;
  }
  return files;
}

/**
 * Feed a fresh plugin the app as cold dev does (route files first, then what each imports, breadth
 * first, in the client then the rsc environment), pausing `pause` ms every `every` transforms.
 * Returns the plugin's CPU time (pauses excluded: nothing runs then but the plugin's own timer) and the
 * final dev map.
 */
export async function coldDev(files, { every = 40, pause = 35, settle = 300, plugin: pluginUrl = PLUGIN } = {}) {
  const root = mkdtempSync(join(tmpdir(), "dev-map-scaling-"));
  try {
    for (const [path, text] of Object.entries(files)) {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), text);
    }
    const { serverFunctionPages } = await import(pluginUrl.href);
    const plugin = serverFunctionPages({ log: () => {} });
    plugin.configResolved({ root, command: "serve" });
    const transform = plugin.transform.handler;
    const has = (id) => files[relative(root, id)] !== undefined;
    const context = (environment) => ({
      environment: { name: environment },
      parse: (code, options) => parseAst(code, options),
      error: (message) => { throw new Error(message); },
      resolve: async (specifier, importer) => {
        if (!specifier.startsWith(".")) return { id: join(root, "node_modules", specifier, "index.js"), external: true };
        const base = resolve(dirname(importer), specifier);
        for (const ext of ["", ".ts", ".tsx"]) if (has(`${base}${ext}`)) return { id: `${base}${ext}`, external: false };
        return null;
      },
    });
    const specifiers = (text) => [...text.matchAll(/from "(\.[^"]+)"/g)].map((m) => m[1]);
    const order = [];
    const seen = new Set();
    const queue = Object.keys(files).filter((path) => path.startsWith("src/routes/")).map((path) => join(root, path));
    for (let id = queue.shift(); id; id = queue.shift()) {
      if (seen.has(id)) continue;
      seen.add(id);
      order.push(id);
      for (const specifier of specifiers(files[relative(root, id)])) {
        const base = resolve(dirname(id), specifier);
        for (const ext of [".ts", ".tsx"]) if (has(`${base}${ext}`)) queue.push(`${base}${ext}`);
      }
    }
    let cpu = 0;
    let count = 0;
    const wall = performance.now();
    for (const environment of ["client", "rsc"])
      for (const id of order) {
        const start = process.cpuUsage();
        await transform.call(context(environment), files[relative(root, id)], id);
        const used = process.cpuUsage(start);
        cpu += used.user + used.system;
        if (++count % every === 0) {
          // The plugin's timer may run here: its CPU is the process's minus nothing else running.
          const before = process.cpuUsage();
          await new Promise((done) => setTimeout(done, pause));
          const during = process.cpuUsage(before);
          cpu += during.user + during.system;
        }
      }
    const before = process.cpuUsage();
    await new Promise((done) => setTimeout(done, settle));
    const during = process.cpuUsage(before);
    cpu += during.user + during.system;
    const map = JSON.parse(readFileSync(join(root, "node_modules/.next-to-start/server-function-pages.json"), "utf8"));
    return { modules: order.length, transforms: count, cpuMs: cpu / 1000, wallMs: performance.now() - wall, map };
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const plugin = process.env.DEV_MAP_PLUGIN ? pathToFileURL(resolve(process.env.DEV_MAP_PLUGIN)) : PLUGIN;
  for (const scale of (process.argv.slice(2).length ? process.argv.slice(2) : ["1", "2", "4"]).map(Number)) {
    const run = await coldDev(scalingApp(scale), { plugin });
    console.log(JSON.stringify({ scale, modules: run.modules, transforms: run.transforms, cpuMs: Math.round(run.cpuMs), wallMs: Math.round(run.wallMs), actions: Object.keys(run.map.actions).length, routes: Object.keys(run.map.routes).length }));
  }
}
