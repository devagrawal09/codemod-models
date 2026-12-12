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

test("routes reached through injected history props in files with no router imports survive remove=true", async () => {
  const app = target["src/App.tsx"].replace('<Route path="/legacy"', '<Route path="/settings" component={Settings} />\n        <Route path="/legacy"');
  for (const navigate of ['({ history }) => history.push("/settings")', '(props) => props.history.replace("/settings?tab=all")', '() => this.props.history.push("/settings")']) {
    const run = await runWorkflow(workflow, {
      target: { ...target, "src/App.tsx": app, "src/Home.tsx": `export const Home = ${navigate};\n` },
      params: { remove: true },
      host: "quickjs",
    });
    assert.ok(run.ok, run.error ?? undefined);
    const [report] = run.output as any[];
    assert.deepEqual(report.dead.map((r: any) => r.path), ["/legacy"]);
    assert.match(run.changes["src/App.tsx"] as string, /path="\/settings"/);
    assert.doesNotMatch(run.changes["src/App.tsx"] as string, /path="\/legacy"/);
  }
});

test("an unknown history prop destination keeps all routes", async () => {
  const run = await runWorkflow(workflow, {
    target: { ...target, "src/Home.tsx": `export const Home = ({ history, next }) => history.push(next);\n` },
    params: { remove: true },
    host: "quickjs",
  });
  assert.ok(run.ok, run.error ?? undefined);
  const [report] = run.output as any[];
  assert.deepEqual(report.dead, []);
  assert.match(report.skipped.join("\n"), /unknown destination/);
  assert.deepEqual(run.changes, {});
});
