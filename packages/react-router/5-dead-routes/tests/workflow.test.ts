// workflow.ts, end to end.
import assert from "node:assert/strict";
import { test } from "node:test";
import { runWorkflow } from "codemod/testing";

const workflow = new URL("../workflow.ts", import.meta.url);
const target = {
  "package.json": JSON.stringify({ dependencies: { "react-router-dom": "^5.3.4" } }),
  "src/App.tsx": `import { Link, Route, Switch } from "react-router-dom";

export function App() {
  return (
    <>
      <Link to="/about">About</Link>
      <Switch>
        <Route exact path="/" component={Home} />
        <Route path="/about" component={About} />
        <Route path="/legacy" component={Legacy} />
        <Route component={NotFound} />
      </Switch>
    </>
  );
}
`,
};

test("reports every route, and the ones no link reaches; edits nothing by default", async () => {
  const run = await runWorkflow(workflow, { target, host: "quickjs" });
  assert.ok(run.ok, run.error ?? undefined);
  const [app] = run.output as any[];
  assert.deepEqual(app.routes.map((r: any) => [r.path, r.links]), [["/", 0], ["/about", 1], ["/legacy", 0], [null, 0]]);
  assert.deepEqual(app.dead.map((r: any) => `${r.file}:${r.line} ${r.path}`), ["src/App.tsx:10 /legacy"]);
  assert.deepEqual(run.changes, {});
});

test("remove=true removes the unreached routes", async () => {
  const run = await runWorkflow(workflow, { target, params: { remove: true }, host: "quickjs" });
  assert.ok(run.ok, run.error ?? undefined);
  const app = run.changes["src/App.tsx"] as string;
  assert.doesNotMatch(app, /legacy/);
  assert.match(app, /path="\/about"/);
});
