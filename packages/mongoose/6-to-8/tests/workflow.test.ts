import { test } from "node:test";
import { assertTree, fixtures, runWorkflow } from "codemod/testing";

const workflow = new URL("../workflow.ts", import.meta.url);
const cases = fixtures(new URL("./fixtures/javascript", import.meta.url));

for (const { name, input, expected } of cases) {
  test(`workflow: ${name}, then rerun`, async () => {
    const first = await runWorkflow(workflow, {
      target: input,
      host: "quickjs",
    });
    assertTree(first, expected);
    const second = await runWorkflow(workflow, {
      target: first.files,
      host: "quickjs",
    });
    assertTree(second, expected);
    assertTree(second, first.files);
  });
}

test("stamp strictQuery only when requested", async () => {
  const target = {
    "main.ts": `import mongoose from "mongoose";
const a = new mongoose.Schema<{active:boolean}>({active:Boolean});
const b = new mongoose.Schema({name:String}, {strict: false});
`,
  };
  const expected = {
    "main.ts": `import mongoose from "mongoose";
const a = new mongoose.Schema<{active:boolean}>({active:Boolean}, { strictQuery: true });
const b = new mongoose.Schema({name:String}, { strictQuery: false, strict: false});
`,
  };
  const params = { assumeNoGlobalStrictQueryOverride: true };
  const first = await runWorkflow(workflow, {
    target,
    params,
    host: "quickjs",
  });
  assertTree(first, expected);
  const second = await runWorkflow(workflow, {
    target: first.files,
    params,
    host: "quickjs",
  });
  assertTree(second, expected);
});
