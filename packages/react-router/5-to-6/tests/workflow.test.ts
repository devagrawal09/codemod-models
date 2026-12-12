// workflow.ts, end to end.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { runWorkflow } from "codemod/testing";

const fixture = (path: string): string => readFileSync(fileURLToPath(new URL(`./workflow-fixtures/plain-js/${path}`, import.meta.url)), "utf8");
const workflow = new URL("../workflow.ts", import.meta.url);
const manifest = (deps: Record<string, string>) => JSON.stringify({ name: "web", dependencies: deps, devDependencies: { "@types/react-router-dom": "^5.3.3" } });

test("the workflow migrates a .jsx app, bumps react-router-dom and drops the v5 types", async () => {
  const run = await runWorkflow(workflow, {
    target: { "package.json": manifest({ "react-router-dom": "^5.3.4" }), "src/App.jsx": fixture("input/src/App.jsx") },
    host: "quickjs",
  });
  assert.ok(run.ok, run.error ?? undefined);
  assert.equal(run.changes["src/App.jsx"], fixture("expected/src/App.jsx"));
  assert.deepEqual(JSON.parse(run.changes["package.json"] as string), { name: "web", dependencies: { "react-router-dom": "^6.30.0" }, devDependencies: {} });
});

test("a file left for you keeps the app on 5 and is reported", async () => {
  const left = `import { useHistory } from "react-router-dom";\nexport function A() { const history = useHistory(); history.push("/x"); return null; }\n`;
  const run = await runWorkflow(workflow, {
    target: { "package.json": manifest({ "react-router-dom": "^5.3.4" }), "src/App.jsx": fixture("input/src/App.jsx"), "src/a.jsx": left },
    host: "quickjs",
  });
  assert.ok(run.ok, run.error ?? undefined);
  assert.equal(run.changes["src/App.jsx"], fixture("expected/src/App.jsx"));
  assert.match(run.changes["src/a.jsx"] as string, /^\/\/ TODO\(react-router-5-to-6\): Review history state/);
  assert.equal(run.changes["package.json"], undefined);
  assert.deepEqual((run.output as any).leftForYou.map((l: any) => l.file), ["src/a.jsx"]);
});

test("an app already on React Router 6 is left alone", async () => {
  const run = await runWorkflow(workflow, {
    target: { "package.json": manifest({ "react-router-dom": "^6.30.0" }), "src/App.jsx": fixture("expected/src/App.jsx") },
    host: "quickjs",
  });
  assert.ok(run.ok, run.error ?? undefined);
  assert.deepEqual(run.changes, {});
});
