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
