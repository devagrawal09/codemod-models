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
