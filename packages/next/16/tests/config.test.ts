// next.config: finding the object through wrappers, reading and editing options.
import { test } from "node:test";
import assert from "node:assert/strict";
import { app, inStep } from "./harness.ts";

const withConfig = (text: string, file = "next.config.ts") => app({ [file]: text, "app/page.tsx": "" });

test("a config exported through a conditional is found when both branches wrap the same object", async () => {
  const target = withConfig(`const config = { output: "standalone" };\nconst analyzed = withAnalyzer(config);\nexport default process.env.SELF_HOSTED ? analyzed : withSentry(analyzed, {});`);
  const result = await inStep(() => { const n = next(); const config = n.configOf("app/page.tsx")!; return [n.configOptionOf(config, "output")?.value, config.wrappers]; }, target);
  assert.deepEqual(result, ["standalone", ["withAnalyzer", "withSentry"]]);
});

test("a config function's own return is the config, not a return inside one of its methods", async () => {
  const target = withConfig(
    `module.exports = (phase) => {\n  return {\n    reactStrictMode: phase === "development",\n    async rewrites() {\n      return [{ source: "/a", destination: "/b" }];\n    },\n  };\n};\n`,
    "next.config.js",
  );
  const result = await inStep(() => { const n = next(); const config = n.configOf("app/page.tsx")!; return [config.shape, n.findConfigOptions(config).map((o) => o.key)]; }, target);
  assert.deepEqual(result, ["function", ["reactStrictMode", "rewrites"]]);
});

test("Next accepts CommonJS in .js and ESM in .mjs or .ts, and missing config is null", async () => {
  const probe = () => {
    const n = next();
    const config = n.nextConfig(n.appRouterApp());
    return config?.kind === "object" ? [config.file, config.wrappers, files.read(config.file).slice(config.start, config.end)] : config;
  };
  assert.deepEqual(await inStep(probe, withConfig(`module.exports = { output: "standalone" };`, "next.config.js")),
    ["next.config.js", [], `{ output: "standalone" }`]);
  assert.deepEqual(await inStep(probe, withConfig(`export default (phase) => ({ output: "standalone" });`, "next.config.mjs")),
    ["next.config.mjs", [], `{ output: "standalone" }`]);
  assert.deepEqual(await inStep(probe, withConfig(`async function config() {
  function helper() { return { ignored: true }; }
  return pluginA(pluginB({ output: "standalone" }));
}
export { config as default };`)), ["next.config.ts", ["pluginA", "pluginB"], `{ output: "standalone" }`]);
  assert.equal(await inStep(probe, app({ "app/page.tsx": "" })), null);
  const unsupported = await inStep(probe, withConfig(`module.exports = {};`, "next.config.cjs"));
  assert.ok(unsupported && !Array.isArray(unsupported) && unsupported.kind === "unknown");
  assert.match(unsupported.unknownOptions[0]!.why, /does not support/);
});

test("config functions with multiple possible results and imported config are unknown", async () => {
  const probe = () => {
    const n = next();
    return n.nextConfig(n.appRouterApp());
  };
  for (const input of [`export default phase => {
  if (phase === "dev") return { basePath: "/dev" };
  return { basePath: "/production" };
};`, `import config from "./shared"; export default config;`]) {
    const config = await inStep(probe, withConfig(input));
    assert.equal(config?.kind, "unknown");
    assert.equal(config?.start, null);
    assert.equal(config?.end, null);
    assert.match(config?.unknownOptions[0]?.why ?? "", /cannot identify a single static config object/);
  }
});

test("spread and computed options are flagged, and unrelated pageExtensions mentions are ignored", async () => {
  const target = app({
    "app/page.jsx": "",
    "app/blog/page.mdx": "",
    "next.config.ts": `import { base } from "./shared";
const unused = { pageExtensions: ["mdx"] };
export default { ...base, [process.env.KEY!]: true, poweredByHeader: Boolean(process.env.FLAG) };`,
  });
  const found = await inStep(() => {
    const n = next();
    const a = n.appRouterApp();
    return [n.appRouterFiles(a).map(r => r.file), n.nextConfig(a)?.unknownOptions];
  }, target);
  assert.deepEqual(found, [["app/page.jsx"], [
    { line: 3, why: "spread options are not evaluated (...base)" },
    { line: 3, why: "computed option keys are not evaluated" },
  ]]);
});

test("dynamic pageExtensions flags provisional inventory without aborting app discovery", async () => {
  const target = withConfig(`import { base } from "./base";
export default { pageExtensions: [...base, "mdx"] };`);
  const got = await inStep(() => {
    const n = next();
    const a = n.appRouterApp();
    return {
      apps: n.appRouterApps(), routes: n.appRouterFiles(a).map(r => r.file),
      flag: a.pageExtensionsUnknown, config: n.nextConfig(a), proxy: n.proxyFile(a),
    };
  }, target);
  assert.deepEqual(got.apps, ["."]);
  assert.deepEqual(got.routes, ["app/page.tsx"]);
  assert.deepEqual(got.flag, {
    kind: "unknown", file: "next.config.ts", line: 2,
    why: "cannot determine pageExtensions statically; expected a non-empty array of strings",
  });
  assert.equal(got.config?.kind, "object");
  assert.ok(got.config?.unknownOptions.some(option => option.line === 2 && option.why.includes("pageExtensions")));
  assert.deepEqual(got.proxy, { ...got.flag, candidates: [] });
});

test("Turbopack script PostCSS configs include TS, MTS, CTS, and nested rc variants", async () => {
  for (const file of ["postcss.config.ts", "postcss.config.mts", "postcss.config.cts", ".config/postcssrc.mts", ".postcssrc"]) {
    const target = {
      "app/page.tsx": "",
      "package.json": JSON.stringify({ dependencies: { next: "^16.0.0", "@tailwindcss/postcss": "^4.1.18" } }),
      [file]: file === ".postcssrc" ? `{"plugins":{"@tailwindcss/postcss":{}}}`
        : `const config = { plugins: { "@tailwindcss/postcss": {} } } satisfies object;\nexport default config;`,
    };
    assert.equal(await inStep(() => next().postcssTailwind(next().appRouterApp()), target), "^4.1.18", file);
  }
});

test("unreadable PostCSS configs are flagged instead of falling through to another config or null", async () => {
  const probe = () => next().postcssTailwind(next().appRouterApp());
  const config = `export default { plugins: opts };`;
  for (const [file, text, reason] of [
    [".postcssrc.yaml", "plugins:\n  '@tailwindcss/postcss': {}", /JSON/],
    [".config/postcssrc.yml", "plugins:\n  '@tailwindcss/postcss': {}", /JSON/],
    [".postcssrc.mts", config, /plugin list/],
    [".postcssrc.cjs", `module.exports = loadConfig();`, /static PostCSS/],
  ] as const) {
    const found = await inStep(probe, app({
      "app/page.tsx": "", [file]: text,
      "postcss.config.ts": `export default { plugins: [] };`,
    }));
    assert.ok(found && typeof found !== "string", file);
    assert.equal(found.file, file);
    assert.match(found.why, reason);
  }
  assert.equal(await inStep(probe, app({ "app/page.tsx": "", "postcss.config.ts": `export default { plugins: { "@tailwindcss/postcss": false } };` })), null);
});
