import { parse } from "codemod/ast-grep";
import { forEachFile, step } from "codemod/workflow";
import { node } from "@codemod-models/nodejs-24";
import { securityFacts } from "@codemod-models/security-facts-1";
import { cryptoInventory } from "../src/index.ts";

/** Classifies the fixture with the Node.js model's crypto facts and returns one line per use, lookalike and marker. */
export default async function probe() {
  const scanned = await step(
    "Classify the fixture",
    forEachFile({ include: ["src/**/*.ts"], language: "typescript" }, async (file) => {
      const facts = securityFacts();
      const ctx = facts.context(node().security(), "typescript");
      const scan = await cryptoInventory().scan(parse(file).root(), ctx, { reach: false });
      if (!scan) return [];
      return [
        ...scan.uses.map((use) => `${use.file}:${use.line} ${use.api} ${use.operation} ${use.proposed} ${use.family}/${use.algorithm}/${use.key_bits}`),
        ...scan.lookalikes.map((item) => `${item.file}:${item.line} lookalike ${item.name}`),
        ...scan.markers.map((item) => `${item.file}:${item.line} marker ${item.value}`),
      ];
    }),
  );
  return { lines: scanned.outputs.flat().sort(), failures: scanned.failures };
}
