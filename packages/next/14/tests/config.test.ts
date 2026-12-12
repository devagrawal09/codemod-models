// next.config: finding the object through wrappers, reading and editing options.
import { test } from "node:test";
import assert from "node:assert/strict";
import { app, changesOf, errorOf, inStep } from "./harness.ts";

const withConfig = (text: string, file = "next.config.mjs") => app({ [file]: text, "app/page.tsx": "" });

test("the config is found through wrapper calls and a variable", async () => {
  const target = withConfig(`import withMDX from "@next/mdx";\nconst config = { output: "standalone" };\nexport default withSentry(withMDX()(config));`);
  const wrappers = await inStep(() => next().configOf("app/page.tsx")!.wrappers, target);
  assert.deepEqual(wrappers, ["withSentry", "withMDX()"]);
});

test("a config function's returned object is the config", async () => {
  const target = withConfig(`module.exports = (phase) => ({ reactStrictMode: true });`, "next.config.js");
  const result = await inStep(() => {
    const n = next();
    const config = n.configOf("app/page.tsx")!;
    return [config.shape, n.configOptionOf(config, "reactStrictMode")?.value];
  }, target);
  assert.deepEqual(result, ["function", true]);
});

test("options are listed with dotted keys", async () => {
  const target = withConfig(`export default { images: { remotePatterns: [] }, experimental: { typedRoutes: true } };`);
  const keys = await inStep(() => { const n = next(); return n.findConfigOptions(n.configOf("app/page.tsx")!).map((o) => o.key); }, target);
  assert.deepEqual(keys, ["images", "images.remotePatterns", "experimental", "experimental.typedRoutes"]);
});

test("a config that exports something else throws", async () => {
  assert.match(await errorOf(() => next().configOf("app/page.tsx"), withConfig(`export default makeConfig;`)), /can't find the config object/);
});

test("redirects() is read when it returns a literal", async () => {
  const target = withConfig(`export default { async redirects() { return [{ source: "/a", destination: "/b", permanent: true }]; } };`);
  const routes = await inStep(() => { const n = next(); return n.configRoutesOf(n.configOf("app/page.tsx")!, "redirects"); }, target);
  assert.deepEqual(routes, [{ source: "/a", destination: "/b", permanent: true }]);
});

test("setting a nested option creates the objects on its path", async () => {
  const target = withConfig(`export default { reactStrictMode: true };`);
  const changes = await changesOf(() => { const n = next(); commitChanges(n.setConfigOption(n.configOf("app/page.tsx")!, "experimental.typedRoutes", "true")); }, target);
  assert.equal(changes["next.config.mjs"], `export default { reactStrictMode: true, experimental: { typedRoutes: true } };`);
});

test("setting an option that exists replaces its value", async () => {
  const target = withConfig(`export default { output: "export" };`);
  const changes = await changesOf(() => { const n = next(); commitChanges(n.setConfigOption(n.configOf("app/page.tsx")!, "output", `"standalone"`)); }, target);
  assert.equal(changes["next.config.mjs"], `export default { output: "standalone" };`);
});

test("renaming an option moves its value to the new key", async () => {
  const target = withConfig(`export default { experimental: { serverComponentsExternalPackages: ["sharp"] } };`);
  const changes = await changesOf(() => { const n = next(); commitChanges(n.renameConfigOption(n.configOf("app/page.tsx")!, "experimental.serverComponentsExternalPackages", "serverExternalPackages")); }, target);
  assert.equal(changes["next.config.mjs"], `export default { experimental: {  }, serverExternalPackages: ["sharp"] };`);
});

test("renaming onto an option that is set throws", async () => {
  const target = withConfig(`export default { experimental: { serverComponentsExternalPackages: [] }, serverExternalPackages: [] };`);
  assert.match(await errorOf(() => { const n = next(); n.renameConfigOption(n.configOf("app/page.tsx")!, "experimental.serverComponentsExternalPackages", "serverExternalPackages"); }, target), /serverExternalPackages is already set/);
});

test("a new option in a multi-line config goes on its own line", async () => {
  const target = withConfig(`export default {\n  reactStrictMode: true,\n};`);
  const changes = await changesOf(() => { const n = next(); commitChanges(n.setConfigOption(n.configOf("app/page.tsx")!, "output", `"standalone"`)); }, target);
  assert.equal(changes["next.config.mjs"], `export default {\n  reactStrictMode: true,\n  output: "standalone",\n};`);
});

test("a config exported through a conditional is found when both branches wrap the same object", async () => {
  const target = withConfig(`const config = { output: "standalone" };\nconst analyzed = withAnalyzer(config);\nexport default process.env.SELF_HOSTED ? analyzed : withSentry(analyzed, {});`);
  const result = await inStep(() => { const n = next(); const config = n.configOf("app/page.tsx")!; return [n.configOptionOf(config, "output")?.value, config.wrappers]; }, target);
  assert.deepEqual(result, ["standalone", ["withAnalyzer", "withSentry"]]);
});
