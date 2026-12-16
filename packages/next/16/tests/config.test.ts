// next.config: finding the object through wrappers, reading and editing options.
import { test } from "node:test";
import assert from "node:assert/strict";
import { app, errorOf, inStep } from "./harness.ts";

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
    return config && [config.file, config.wrappers, files.read(config.file).slice(config.start, config.end)];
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
  assert.match(await errorOf(probe, withConfig(`module.exports = {};`, "next.config.cjs")), /does not support/);
});

test("config functions with multiple possible results and imported config are unknown", async () => {
  const probe = () => {
    const n = next();
    return n.nextConfig(n.appRouterApp());
  };
  assert.match(await errorOf(probe, withConfig(`export default phase => {
  if (phase === "dev") return { basePath: "/dev" };
  return { basePath: "/production" };
};`)), /can't find the config object/);
  assert.match(await errorOf(probe, withConfig(`import config from "./shared"; export default config;`)), /can't find the config object/);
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
    { line: 3, why: "spread options are not evaluated" },
    { line: 3, why: "computed option keys are not evaluated" },
  ]]);
  assert.match(await errorOf(() => next().appRouterApps(), withConfig(`export default { pageExtensions: [...base, "mdx"] };`)),
    /can't determine pageExtensions statically/);
});
