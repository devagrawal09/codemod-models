import assert from "node:assert/strict";
import { test } from "node:test";
import { assertTree, runWorkflow } from "codemod/testing";

test("report a query that uses an imported model without changing either file", async () => {
  const workflow = new URL("../workflow.ts", import.meta.url);
  const target = new URL(
    "./fixtures/javascript/project-imported/input/",
    import.meta.url,
  );
  const run = await runWorkflow(workflow, { target, host: "quickjs" });
  assertTree(run, target);
  const findings = run.logs.flatMap(({ line }) =>
    line.startsWith("[") ? JSON.parse(line) : [],
  );
  assert.deepEqual(
    findings.map(({ model, fields, queryLocation, schemaLocation, reason }) => [
      model,
      fields,
      queryLocation.path,
      schemaLocation.path,
      reason,
    ]),
    [["Person", ["name"], "query.js", "model.js", "no-declared-leading-index"]],
  );
});

test("finds the exported model behind an import alias even when the exporter has the alias as a local name", async () => {
  const workflow = new URL("../workflow.ts", import.meta.url);
  const run = await runWorkflow(workflow, {
    target: {
      "model.js": `import {Schema, model} from "mongoose";
const User = model("Account", new Schema({ name: {type: String, index: true} }));
export const Person = model("Person", new Schema({ name: String }));
`,
      "query.js": `import { Person as User } from "./model.js";
User.find({name:"Lee"});`,
    },
    host: "quickjs",
  });
  const findings = run.logs.flatMap(({ line }) =>
    line.startsWith("[") ? JSON.parse(line) : [],
  );
  assert.deepEqual(findings.map(({ model, fields }) => [model, fields]), [
    ["Person", ["name"]],
  ]);
});

test("counts a declared array element index but not an unindexed array", async () => {
  const workflow = new URL("../workflow.ts", import.meta.url);
  const run = await runWorkflow(workflow, {
    target: {
      "query.js": `import {Schema, model} from "mongoose";
const Post = model("Post", new Schema({ tags: [{type: String, index: true}], labels: [String] }));
Post.find({tags: "news", labels: "important"});`,
    },
    host: "quickjs",
  });
  const findings = run.logs.flatMap(({ line }) =>
    line.startsWith("[") ? JSON.parse(line) : [],
  );
  assert.deepEqual(findings.map(({ fields }) => fields), [["labels"]]);
});
