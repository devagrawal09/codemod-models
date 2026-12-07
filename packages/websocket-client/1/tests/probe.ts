import { parse } from "codemod/ast-grep";
import { forEachFile, step } from "codemod/workflow";
import { scanPython } from "../../../pqc-audit/src/python-scan.ts";
import { websocketClient } from "../src/index.ts";

export default async function probe() {
  const scanned = await step("Classify websocket-client calls", forEachFile({ include: ["**/*.py"], language: "python" }, async (file) => {
    const root = parse(file).root();
    const scan = await scanPython(root, root.text(), websocketClient().security());
    return scan && {
      models: scan.models,
      missing: scan.notInApiTable,
      uses: scan.uses.map(({ line, api, operation, protocol, proposed, algorithm }) => ({ line, api, operation, protocol, proposed, algorithm })),
    };
  }));
  return { outputs: scanned.outputs, failures: scanned.failures };
}
