import { parse } from "codemod/ast-grep";
import { forEachFile, step } from "codemod/workflow";
import { cryptoInventory } from "@codemod-models/crypto-inventory-1";
import model from "../src/index.ts";

export default async function probe() {
  const result = await step("Inventory OpenSK APIs", forEachFile({ include: "src/lib.rs", language: "rust" }, async (file) => {
    const scan = await cryptoInventory().scanRust(parse(file).root(), model().security(), []);
    return scan?.uses.map(({ api, operation, family, key_bits }) => [api, operation, family, key_bits]) ?? [];
  }));
  return { uses: result.outputs.flat(), failures: result.failures };
}
