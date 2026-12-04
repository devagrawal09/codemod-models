import { step } from "codemod/workflow";
import type { StepOptions } from "codemod:workflow";
import { demo } from "@codemod-models/demo-2";
import { helper } from "./src/helper.ts";
import lodash from "lodash";

/** Migrates demo 1 to 2. */
export default async function main() {
  const options: StepOptions | undefined = undefined;
  const fs = await step("Load", async () => (await import("node:fs")).constants.F_OK);
  return step("Run", () => [demo(), helper(), lodash.identity(1), fs, options]);
}
