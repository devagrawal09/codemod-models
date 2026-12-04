/** By config. */
import { step } from "codemod/workflow";
import { demo } from "@codemod-models/demo-2";
import lodash from "lodash";
export default async function main() {
  const early = demo();
  return step("Run", () => [early, lodash]);
}
