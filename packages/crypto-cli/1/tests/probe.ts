import { forEachFile, step } from "codemod/workflow";
import { cryptoCli } from "../src/index.ts";

/** Reads the fixture's files as command lines and returns one line per record. */
export default async function probe() {
  const scanned = await step(
    "Command lines in the fixture",
    forEachFile({ include: ["**/*"] }, (file) =>
      cryptoCli()
        .commands(file.path, file.text)
        .map((record) => `${record.file}:${record.line} ${record.api} ${record.operation} ${record.proposed} ${record.family}/${record.algorithm}/${record.key_bits}`),
    ),
  );
  return { lines: scanned.outputs.flat().sort(), failures: scanned.failures };
}
