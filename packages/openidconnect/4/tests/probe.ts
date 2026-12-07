import { parse } from "codemod/ast-grep";
import { files } from "codemod/files";
import { forEachFile, step } from "codemod/workflow";
import { cryptoInventory } from "@codemod-models/crypto-inventory-1";
import model from "../src/index.ts";

/** Reads the fixture's Rust files with this crate's facts and returns one line per use, lookalike and import. */
export default async function probe() {
  const scanned = await step(
    "Read the fixture with the crate's facts",
    forEachFile({ include: ["src/**/*.rs"], language: "rust" }, async (file) => {
      const root = parse(file).root();
      const versions = cryptoInventory().crateVersions(file.path, (path) => { try { return files.exists(path) ? files.read(path) : null; } catch { return null; } });
      const scan = await cryptoInventory().scanRust(root, model().security(), [], versions);
      if (!scan) return [];
      return [
        ...scan.uses.map((use) => `${use.file}:${use.line} ${use.api} ${use.operation} ${use.protocol} ${use.proposed} ${use.family}/${use.algorithm}/${use.key_bits}`),
        ...scan.lookalikes.map((item) => `${item.file}:${item.line} lookalike ${item.name}`),
        ...scan.imports.map((item) => `${item.file}:${item.line} import ${item.crate}`),
      ];
    }),
  );
  return { lines: scanned.outputs.flat().sort(), failures: scanned.failures };
}
