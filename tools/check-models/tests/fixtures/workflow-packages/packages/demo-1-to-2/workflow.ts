/** By name. */
import { step } from "codemod/workflow";
import { demo } from "@codemod-models/demo-2";
import { helper } from "./src/helper.ts";
export default async function main() {
  return step("Run", () => [demo(), helper()]);
}
