import { commitChanges, step } from "codemod/workflow";
import { tanstackQuery } from "@codemod-models/tanstack-query-4";

// codemod run ./examples/rename-query-key --param from='["todos"]' --param to='["tasks"]'
// Keys with a dynamic part where the prefix would be are skipped unless --param unsure=throw.
export default async function main({ params }: { params: Record<string, string> }) {
  await step("Rename the key", () => {
    const from = JSON.parse(params.from!);
    const to = JSON.parse(params.to!);
    const unsure = params.unsure === "throw" ? "throw" : "skip";
    commitChanges(tanstackQuery().renameQueryKey(from, to, { unsure }));
  });
}
