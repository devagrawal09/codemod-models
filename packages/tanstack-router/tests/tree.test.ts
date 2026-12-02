import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { inStep } from "./helpers.ts";

// A stand-in for @tanstack/router-cli that records the options it was run with.
const FAKE_CLI = fileURLToPath(new URL("./fake-tsr", import.meta.url));

test("generateRouteTrees runs tsr generate in each project with the bundler's router options, leaving no tsr.config.json", async () => {
  const run = await inStep(
    {
      "apps/web/package.json": JSON.stringify({ dependencies: { "@tanstack/react-router": "^1.0.0" } }),
      "apps/web/vite.config.ts": `import { tanstackRouter } from '@tanstack/router-plugin/vite'
export default { plugins: [tanstackRouter({ routesDirectory: './app/routes', generatedRouteTree: './app/tree.gen.ts' })] }
`,
    },
    "return tanstackRouter().projects;",
    `  await step("Regenerate route trees", generateRouteTrees(result as any, { cli: ${JSON.stringify(FAKE_CLI)} }));`,
    ["child_process"],
  );
  assert.deepEqual(run.changes, {
    "apps/web/app/tree.gen.ts": `// generate {"routesDirectory":"./app/routes","generatedRouteTree":"./app/tree.gen.ts"}\n`,
  });
});
