import assert from "node:assert/strict";
import { test } from "node:test";
import { runWorkflow } from "codemod/testing";
import { migrate, RR5 } from "./helpers.ts";

const workflow = new URL("../workflow.ts", import.meta.url);
const imports = `import { Switch, Route } from "react-router-dom";\n`;
const users = `const User = () => <b>User</b>;\nexport function Users() { return <Switch><Route exact path="/users/:id" component={User} /></Switch>; }\n`;
const app = `export const App = () => <Switch><Route path="/users"><Users /></Route></Switch>;\n`;

test("a Switch mounted under a prefix route in the same file is left for review", async () => {
  const input = imports + users + app;
  const result = await migrate({ "package.json": RR5, "src/App.tsx": input }, "src/App.tsx");
  assert.match(result.left ?? "", /nested routes/);
  assert.equal(result.text.slice(result.text.indexOf("\n") + 1), input);
});

test("a Switch mounted under a prefix route across files also keeps the app on 5", async () => {
  const run = await runWorkflow(workflow, {
    target: {
      "package.json": RR5,
      "src/App.tsx": imports + `import { Users } from "./Users";\n` + app,
      "src/Users.tsx": imports + users,
    },
    host: "quickjs",
  });
  assert.ok(run.ok, run.error ?? undefined);
  assert.equal(run.changes["package.json"], undefined);
  assert.match(run.changes["src/Users.tsx"] as string, /^\/\/ TODO.*nested routes/);
  assert.match(run.changes["src/App.tsx"] as string, /^\/\/ TODO.*nested routes/);
});

test("repeated workflow runs still report untouched TODO files and keep the app on 5", async () => {
  const target = {
    "package.json": RR5,
    "src/App.tsx": imports + `export const App = () => <Switch><Route exact path="/"><main /></Route></Switch>;\n`,
    "src/Left.jsx": `import { Prompt } from "react-router-dom";\nexport const Left = () => <Prompt message="Leave?" />;\n`,
  };
  const first = await runWorkflow(workflow, { target, host: "quickjs" });
  assert.ok(first.ok, first.error ?? undefined);
  assert.equal(first.changes["package.json"], undefined);
  assert.match(first.changes["src/App.tsx"] as string, /<Routes>/);
  assert.match(first.changes["src/Left.jsx"] as string, /^\/\/ TODO\(react-router-5-to-6\)/);

  const rerun = await runWorkflow(workflow, { target: { ...target, ...first.changes }, host: "quickjs" });
  assert.ok(rerun.ok, rerun.error ?? undefined);
  assert.deepEqual(rerun.changes, {});
  assert.deepEqual(rerun.output, first.output);

  const resolved = await runWorkflow(workflow, { target: { ...target, ...first.changes, "src/Left.jsx": "export const Left = () => null;\n" }, host: "quickjs" });
  assert.ok(resolved.ok, resolved.error ?? undefined);
  assert.equal(JSON.parse(resolved.changes["package.json"] as string).dependencies["react-router-dom"], "^6.30.0");
});

for (const [name, source, reason] of [
  ["NavLink active styling", `import { NavLink as N } from "react-router-dom"; export const A = () => <N to="/x" activeClassName="on" />;`, /NavLink active styling/],
  ["NavLink active style", `import { NavLink } from "react-router-dom"; export const A = () => <NavLink to="/x" activeStyle={{ color: "red" }} />;`, /NavLink active styling/],
  ["NavLink exact", `import { NavLink as N } from "react-router-dom"; export const A = () => <N to="/x" exact />;`, /NavLink active styling/],
  ["Link object with state", `import { Link } from "react-router-dom"; export const A = () => <Link to={{ pathname: "/x", state: { from: "/y" } }} />;`, /Link or NavLink destinations/],
  ["relative Link", `import { Link } from "react-router-dom"; export const A = () => <Link to="edit" />;`, /Link or NavLink destinations/],
  ["namespace Route", `import * as RR from "react-router-dom"; export const A = () => <RR.Route exact path="/" component={Home} />;`, /namespace imports/],
  ["StaticRouter", `import { StaticRouter } from "react-router-dom"; export const A = () => <StaticRouter location="/" />;`, /changed v6 API/],
  ["matchPath", `import { matchPath as match } from "react-router"; export const A = match("/x", { path: "/x", exact: true });`, /changed v6 API/],
  ["Router with history", `import { Router } from "react-router-dom"; export const A = () => <Router history={history} />;`, /changed v6 API/],
] as const) {
  test(`${name} is left for review`, async () => {
    const result = await migrate({ "package.json": RR5, "src/App.tsx": source }, "src/App.tsx");
    assert.match(result.left ?? "", reason);
    assert.equal(result.text.slice(result.text.indexOf("\n") + 1), source);
  });
}

test("a plain absolute NavLink and a shadowing local Link are untouched", async () => {
  const source = `import { Link, NavLink as N } from "react-router-dom";\nexport const A = (Link) => <><N to="/x" /><Link to="edit" /></>;\n`;
  const result = await migrate({ "package.json": RR5, "src/App.tsx": source }, "src/App.tsx");
  assert.equal(result.left, null);
  assert.equal(result.text, source);
});
