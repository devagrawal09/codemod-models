import { test } from "node:test";
import assert from "node:assert/strict";
import { inStep } from "./helpers.ts";

const APP = `{ dir: ".", manifest: "package.json", configFile: null, appDir: "app", hasSrc: false }`;
const NO_FONTS = `{ calls: [], googleExports: [] }`;
const TARGET = { "package.json": JSON.stringify({ name: "app", dependencies: { next: "16.2.0" } }), "app/page.tsx": "export default function Home() { return null; }\n" };

test("standIns writes every stand-in by default, and nothing until the workflow commits", async () => {
  const run = await inStep(TARGET, `const { written } = tanstackStart().nextCompat.standIns(${APP}, ${NO_FONTS}); return written;`);
  const written = run.output as string[];
  assert.ok(written.includes("src/start/next/link.tsx") && written.includes("src/start/next/image.tsx") && written.includes("src/start/actions.ts"));
  assert.deepEqual(Object.keys(run.changes), []);
});

test("standIns({ only }) writes the stand-ins named and the ones they import", async () => {
  const run = await inStep(
    TARGET,
    `const { changes, written } = tanstackStart().nextCompat.standIns(${APP}, ${NO_FONTS}, { only: ["next/link", "next/headers"] });
     commitChanges(changes);
     return written;`,
  );
  assert.deepEqual((run.output as string[]).sort(), ["src/start/next/headers.ts", "src/start/next/link.tsx", "src/start/next/syncable.ts", "src/start/search.ts"]);
  assert.deepEqual(Object.keys(run.changes).sort(), run.output);
});

test("nitroServer rewrites a server recipe for Nitro's output and commits nothing", async () => {
  const run = await inStep(
    TARGET,
    `const recipe = { stage: { index: 0, base: "node", name: null, instructions: [] }, app: "", sourcePrefix: "/app/", workdir: "/app", extras: [], commands: [], note: null,
       output: { instruction: { keyword: "COPY", text: "COPY /app/dist ./", args: "/app/dist ./", start: 0, end: 0 }, flags: ["--from=build"], from: "build", sources: ["/app/dist"], destination: "./" } };
     return tanstackStart().nitroServer([recipe]).map((edit) => edit.text);`,
  );
  assert.deepEqual(run.output, ["COPY --from=build /app/.output ./.output"]);
});
