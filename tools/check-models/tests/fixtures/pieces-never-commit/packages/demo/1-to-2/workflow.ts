import { commitChanges, step } from "codemod/workflow";
/** A workflow commits. */
export default async function main() {
  await step("Commit", () => commitChanges([]));
}
