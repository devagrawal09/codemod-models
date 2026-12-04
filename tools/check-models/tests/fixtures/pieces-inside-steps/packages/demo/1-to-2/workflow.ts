import { forEachFile, step } from "codemod/workflow";
import { demo, helperA, type Thing } from "@codemod-models/demo-2";
import * as models from "@codemod-models/demo-2";

const top = demo();

/** Called from a step only. */
function inStep() {
  return helperA();
}

/** Called from the body. */
function inBody() {
  return helperA();
}

/** Migrates demo. */
export default async function main() {
  const t: Thing | null = null;
  const a = demo();
  await step("Run", () => demo().run());
  await step("Local", () => inStep());
  await step("Files", forEachFile("**/*.ts", () => {
    helperA();
  }));
  inBody();
  const b = models.helperA();
  return [t, a, b, top];
}
