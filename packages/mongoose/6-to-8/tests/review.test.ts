import assert from "node:assert/strict";
import { test } from "node:test";
import { runWorkflow } from "codemod/testing";

const workflow = new URL("../workflow.ts", import.meta.url);

test("create with spread documents keeps its callback for manual migration", async () => {
  const source = `import mongoose from "mongoose";
const schema = new mongoose.Schema({ name: String }, { strictQuery: true });
const User = mongoose.model("User", schema);
async function job() {
  User.create({name: "a"}, {name: "b"}, (err, first) => { use(err, first); });
}
`;
  const run = await runWorkflow(workflow, {
    target: { "job.js": source },
    host: "quickjs",
  });
  assert.match(run.files["job.js"], /TODO\(mongoose-6-to-8\): .*create\(\)/);
  assert.ok(run.files["job.js"].endsWith(source));
});

test("leaves a declared Mongoose 8 app unchanged even when asked to stamp strictQuery", async () => {
  const target = {
    "package.json": JSON.stringify({ dependencies: { mongoose: "^8.0.0" } }),
    "job.js": `import mongoose from "mongoose";
const schema = new mongoose.Schema({ name: String });`,
  };
  const run = await runWorkflow(workflow, {
    target,
    params: { assumeNoGlobalStrictQueryOverride: true },
    host: "quickjs",
  });
  assert.deepEqual(run.files, target);
});

for (const [name, binding, construction] of [
  ["var require", `var mongoose = require("mongoose");`, "mongoose."],
  ["let require", `let mongoose = require("mongoose");`, "mongoose."],
  [
    "destructured members",
    `import mongoose from "mongoose"; const { Schema, model } = mongoose;`,
    "",
  ],
]) {
  test(`recognizes remove on a model built with ${name}`, async () => {
    const run = await runWorkflow(workflow, {
      target: {
        "job.js": `${binding}
const schema = new ${construction}Schema({ name: String }, { strictQuery: true });
const User = ${construction}model("User", schema);
async function job() { await User.remove({name: "a"}); }
`,
      },
      host: "quickjs",
    });
    assert.match(run.files["job.js"], /TODO\(mongoose-6-to-8\): .*Review remove\(\)/);
  });
}

for (const [name, body, note] of [
  ["array remove hook", `schema.pre(["save", "remove"], () => {});`, /Review remove middleware/],
  ["used document delete result", `const user = new User(); const removed = await user.deleteOne();`, /Review the result of document\.deleteOne/],
  ["removed mapReduce", `await User.mapReduce({});`, /Replace removed Model\.mapReduce/],
] as const) {
  test(`flags ${name}`, async () => {
    const run = await runWorkflow(workflow, {
      target: {
        "job.js": `import mongoose from "mongoose";
const schema = new mongoose.Schema({ name: String }, { strictQuery: true });
const User = mongoose.model("User", schema);
async function job() { ${body} }
`,
      },
      host: "quickjs",
    });
    assert.match(run.files["job.js"], note);
  });
}
